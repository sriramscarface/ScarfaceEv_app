import Combine
import Foundation

@MainActor
final class AuthService: ObservableObject {
    @Published var currentUser: User?
    @Published var isAuthenticated = false
    @Published var isLoadingUser = true
    @Published var authError: String?

    private let backend = BackendService.shared

    init() {
        Task { await restoreSession() }
    }

    func requestEmailOTP(email: String, name: String = "") async throws {
        try await backend.requestOTP(email: email, name: name)
    }

    func verifyEmailOTP(email: String, code: String) async throws {
        isLoadingUser = true
        defer { isLoadingUser = false }
        authError = nil
        currentUser = try await backend.verifyOTP(email: email, code: code)
        isAuthenticated = true
    }

    func signOut() {
        backend.signOut()
        currentUser = nil
        isAuthenticated = false
    }

    func updateUserProfile(name: String? = nil, profileImageURL: String? = nil) async throws {
        guard var user = currentUser else { return }
        guard let userId = user.id else { throw BackendError.invalidData }
        if let name { user.name = name }
        if let profileImageURL { user.profileImageURL = profileImageURL }
        try await backend.updateUser(user)
        currentUser = try await backend.getUser(uid: userId)
    }

    func refreshCurrentUser() async {
        guard let userId = currentUser?.id else { return }
        do {
            currentUser = try await backend.getUser(uid: userId)
        } catch {
            authError = error.localizedDescription
        }
    }

    func addHostRole() async throws {
        currentUser = try await backend.addHostRole()
    }

    func deleteAccount() async throws {
        try await backend.deleteAccount()
        currentUser = nil
        isAuthenticated = false
    }

    private func restoreSession() async {
        guard backend.token != nil else {
            isLoadingUser = false
            return
        }
        do {
            currentUser = try await backend.currentUser()
            isAuthenticated = true
        } catch {
            currentUser = nil
            isAuthenticated = false
            authError = error.localizedDescription
            if let backendError = error as? BackendError,
               case let .server(message) = backendError,
               message.hasPrefix("Your session expired.") || message == "Account not found." {
                backend.setToken(nil)
            }
        }
        isLoadingUser = false
    }
}
