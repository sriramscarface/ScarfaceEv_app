import Foundation
import UIKit

final class ListenerRegistration {
    private let cancelTask: () -> Void

    init(_ cancelTask: @escaping () -> Void) {
        self.cancelTask = cancelTask
    }

    func remove() { cancelTask() }
}

@MainActor
final class BackendService {
    static let shared = BackendService()
    private(set) var token: String? = SessionTokenStore.read()

    private var baseURL: URL? {
        let configured = UserDefaults.standard.string(forKey: "ScarfaceAPIURL")
            ?? Bundle.main.object(forInfoDictionaryKey: "ScarfaceAPIURL") as? String
        guard let configured, !configured.isEmpty,
              let url = URL(string: configured),
              url.scheme == "https",
              url.host != nil,
              url.user == nil,
              url.password == nil,
              url.query == nil,
              url.fragment == nil else { return nil }
        return url
    }

    private let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }()

    private let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }()

    private init() {}

    func setToken(_ token: String?) {
        self.token = token
        SessionTokenStore.write(token)
    }

    func url(for path: String) -> URL? {
        guard let baseURL else { return nil }
        return URL(string: path, relativeTo: baseURL)?.absoluteURL
    }

    func requestOTP(email: String, name: String) async throws {
        struct Body: Encodable { let email: String; let name: String }
        let _: EmptyResponse = try await request("/api/auth/request-otp", method: "POST", body: Body(email: email, name: name))
    }

    func verifyOTP(email: String, code: String) async throws -> User {
        struct Body: Encodable { let email: String; let code: String }
        struct Result: Decodable { let token: String; let user: User }
        let result: Result = try await request("/api/auth/verify-otp", method: "POST", body: Body(email: email, code: code))
        setToken(result.token)
        return result.user
    }

    func currentUser() async throws -> User {
        struct Result: Decodable { let user: User }
        let result: Result = try await request("/api/auth/me", method: "GET", body: Optional<EmptyBody>.none)
        return result.user
    }

    func signOut() { setToken(nil) }

    func saveUser(_ user: User) async throws { try await updateUser(user) }

    func getUser(uid: String) async throws -> User {
        struct Result: Decodable { let user: User }
        let result: Result = try await request("/api/users/\(uid)", method: "GET", body: Optional<EmptyBody>.none)
        return result.user
    }

    func updateUser(_ user: User) async throws {
        struct Body: Encodable { let name: String?; let profileImageURL: String?; let phoneNumber: String? }
        let body = Body(name: user.name, profileImageURL: user.profileImageURL, phoneNumber: user.phoneNumber)
        let _: UserEnvelope = try await request("/api/users/me", method: "PATCH", body: body)
    }

    func updateUserCredits(userId: String, creditsChange: Int) async throws {
        struct Body: Encodable { let delta: Int }
        let _: UserEnvelope = try await request("/api/users/me/credits", method: "PATCH", body: Body(delta: creditsChange))
    }

    func addHostRole() async throws -> User {
        struct Result: Decodable { let user: User }
        let result: Result = try await request("/api/users/me/roles", method: "PATCH", body: RoleBody(role: "host"))
        return result.user
    }

    func deleteAccount() async throws {
        let _: EmptyResponse = try await request("/api/users/me", method: "DELETE", body: Optional<EmptyBody>.none)
        setToken(nil)
    }

    func uploadProfileImage(userId: String, image: UIImage) async throws -> String {
        guard let data = image.jpegData(compressionQuality: 0.7) else { throw BackendError.imageEncodingFailed }
        let result: UserEnvelope = try await request(
            "/api/users/me/avatar",
            method: "POST",
            body: AvatarBody(contentType: "image/jpeg", data: data.base64EncodedString())
        )
        guard let imageURL = result.user.profileImageURL,
              let absoluteURL = url(for: imageURL) else { throw BackendError.invalidResponse }
        return absoluteURL.absoluteString
    }

    func deleteProfileImage(userId: String) async throws {
        let _: EmptyResponse = try await request("/api/users/me/avatar", method: "DELETE", body: Optional<EmptyBody>.none)
    }

    func saveCharger(_ charger: Charger) async throws -> String {
        let result: ItemEnvelope<Charger> = try await request("/api/stations", method: "POST", body: charger)
        guard let id = result.item.id else { throw BackendError.invalidResponse }
        return id
    }

    func getCharger(id: String) async throws -> Charger {
        let result: ItemEnvelope<Charger> = try await request("/api/stations/\(id)?format=native", method: "GET", body: Optional<EmptyBody>.none)
        return result.item
    }

    func updateCharger(_ charger: Charger) async throws {
        guard let id = charger.id else { throw BackendError.invalidData }
        let _: ItemEnvelope<Charger> = try await request("/api/stations/\(id)?format=native", method: "PATCH", body: charger)
    }

    func getChargersByHost(hostId: String) async throws -> [Charger] {
        try await listChargers(path: "/api/stations?format=native&hostId=\(hostId)")
    }

    func listenToHostChargers(hostId: String, completion: @escaping ([Charger]) -> Void) -> ListenerRegistration {
        poll(interval: 6) { [weak self] in
            guard let self else { return }
            completion(try await self.getChargersByHost(hostId: hostId))
        }
    }

    func deleteCharger(id: String) async throws {
        let _: EmptyResponse = try await request("/api/stations/\(id)", method: "DELETE", body: Optional<EmptyBody>.none)
    }

    func listenToAvailableChargers(completion: @escaping ([Charger]) -> Void) -> ListenerRegistration {
        poll(interval: 6) { [weak self] in
            guard let self else { return }
            let chargers = try await self.listChargers(path: "/api/stations?format=native")
            completion(chargers.filter { $0.status == .available })
        }
    }

    func createBooking(_ booking: Booking) async throws -> String {
        let result: ItemEnvelope<Booking> = try await request("/api/bookings", method: "POST", body: booking)
        guard let id = result.item.id else { throw BackendError.invalidResponse }
        return id
    }

    func updateBooking(_ booking: Booking) async throws {
        guard let id = booking.id else { throw BackendError.invalidData }
        let _: ItemEnvelope<Booking> = try await request("/api/bookings/\(id)", method: "PATCH", body: booking)
    }

    func getBooking(id: String) async throws -> Booking {
        let result: ItemEnvelope<Booking> = try await request("/api/bookings/\(id)?format=native", method: "GET", body: Optional<EmptyBody>.none)
        return result.item
    }

    func listenToBooking(id: String, completion: @escaping (Booking?) -> Void) -> ListenerRegistration {
        poll(interval: 4) { [weak self] in
            guard let self else { return }
            completion(try await self.getBooking(id: id))
        } onError: { _ in completion(nil) }
    }

    func listenToIncomingRequests(hostId: String, completion: @escaping ([Booking]) -> Void) -> ListenerRegistration {
        poll(interval: 5) { [weak self] in
            guard let self else { return }
            let result = try await self.listBookings()
            completion(result.filter { $0.hostId == hostId && $0.status == .pending })
        }
    }

    func getPastBookings(userId: String) async throws -> [Booking] {
        let bookings = try await listBookings()
        return bookings
            .filter { $0.hostId == userId || $0.driverId == userId }
            .filter { [.accepted, .declined, .completed, .active].contains($0.status) }
            .sorted { $0.requestedAt.dateValue() > $1.requestedAt.dateValue() }
    }

    private func listChargers(path: String) async throws -> [Charger] {
        let result: ItemsEnvelope<Charger> = try await request(path, method: "GET", body: Optional<EmptyBody>.none)
        return result.items
    }

    private func listBookings() async throws -> [Booking] {
        let result: ItemsEnvelope<Booking> = try await request("/api/bookings?format=native", method: "GET", body: Optional<EmptyBody>.none)
        return result.items
    }

    private func poll(interval: UInt64, action: @escaping () async throws -> Void, onError: @escaping (Error) -> Void = {
        print("Backend polling failed: \($0.localizedDescription)")
    }) -> ListenerRegistration {
        let task = Task { @MainActor in
            while !Task.isCancelled {
                do { try await action() } catch { onError(error) }
                try? await Task.sleep(for: .seconds(interval))
            }
        }
        return ListenerRegistration { task.cancel() }
    }

    private func request<Response: Decodable, Body: Encodable>(
        _ path: String,
        method: String,
        body: Body?
    ) async throws -> Response {
        guard let url = url(for: path) else { throw BackendError.configuration }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try encoder.encode(body)
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw BackendError.invalidResponse }
        guard (200..<300).contains(response.statusCode) else {
            let message = (try? decoder.decode(ErrorResponse.self, from: data).error) ?? "Request failed (\(response.statusCode))."
            throw BackendError.server(message)
        }
        if Response.self == EmptyResponse.self { return try decoder.decode(Response.self, from: Data("{}".utf8)) }
        return try decoder.decode(Response.self, from: data)
    }
}

private struct EmptyBody: Encodable {}
private struct EmptyResponse: Decodable {}
private struct UserEnvelope: Decodable { let user: User }
private struct ItemEnvelope<T: Decodable>: Decodable { let item: T }
private struct ItemsEnvelope<T: Decodable>: Decodable { let items: [T] }
private struct ErrorResponse: Decodable { let error: String }
private struct RoleBody: Encodable { let role: String }
private struct AvatarBody: Encodable { let contentType: String; let data: String }

enum BackendError: Error, LocalizedError {
    case imageEncodingFailed
    case invalidData
    case invalidResponse
    case configuration
    case server(String)

    var errorDescription: String? {
        switch self {
        case .imageEncodingFailed: "Could not encode the profile image."
        case .invalidData: "The data is missing a required identifier."
        case .invalidResponse: "The server returned an invalid response."
        case .configuration: "Set ScarfaceAPIURL in the app's Info.plist to the deployed HTTPS API base URL."
        case .server(let message): message
        }
    }
}
