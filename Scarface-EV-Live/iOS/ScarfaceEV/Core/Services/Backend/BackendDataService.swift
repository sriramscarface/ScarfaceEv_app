import Foundation

@MainActor
final class BackendDataService {
    static let shared = BackendDataService()
    private let backend = BackendService.shared

    private init() {}

    func saveUser(_ user: User) async throws { try await backend.saveUser(user) }
    func getUser(uid: String) async throws -> User { try await backend.getUser(uid: uid) }
    func updateUser(_ user: User) async throws { try await backend.updateUser(user) }
    func updateUserCredits(userId: String, creditsChange: Int) async throws {
        try await backend.updateUserCredits(userId: userId, creditsChange: creditsChange)
    }

    func saveCharger(_ charger: Charger) async throws -> String { try await backend.saveCharger(charger) }
    func getCharger(id: String) async throws -> Charger { try await backend.getCharger(id: id) }
    func updateCharger(_ charger: Charger) async throws { try await backend.updateCharger(charger) }
    func getChargersByHost(hostId: String) async throws -> [Charger] {
        try await backend.getChargersByHost(hostId: hostId)
    }
    func listenToHostChargers(hostId: String, completion: @escaping ([Charger]) -> Void) -> ListenerRegistration {
        backend.listenToHostChargers(hostId: hostId, completion: completion)
    }
    func listenToAvailableChargers(completion: @escaping ([Charger]) -> Void) -> ListenerRegistration {
        backend.listenToAvailableChargers(completion: completion)
    }
    func deleteCharger(id: String) async throws { try await backend.deleteCharger(id: id) }

    func createBooking(_ booking: Booking) async throws -> String { try await backend.createBooking(booking) }
    func updateBooking(_ booking: Booking) async throws { try await backend.updateBooking(booking) }
    func getBooking(id: String) async throws -> Booking { try await backend.getBooking(id: id) }
    func listenToBooking(id: String, completion: @escaping (Booking?) -> Void) -> ListenerRegistration {
        backend.listenToBooking(id: id, completion: completion)
    }
    func listenToIncomingRequests(hostId: String, completion: @escaping ([Booking]) -> Void) -> ListenerRegistration {
        backend.listenToIncomingRequests(hostId: hostId, completion: completion)
    }
    func getPastBookings(userId: String) async throws -> [Booking] {
        try await backend.getPastBookings(userId: userId)
    }
}
