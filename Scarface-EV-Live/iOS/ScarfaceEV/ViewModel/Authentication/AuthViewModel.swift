import SwiftUI
import Combine

@MainActor
class AuthViewModel: ObservableObject {
    @Published var email = ""
    @Published var name = ""
    @Published var code = ""
    @Published var codeRequested = false
    @Published var isLoading = false
    @Published var errorMessage: String?
    
    private var authService: AuthService
    
    init(authService: AuthService) {
        self.authService = authService
    }
    
    var isFormValid: Bool {
        email.contains("@") && (!codeRequested || code.count == 6)
    }
    
    func signUp() async {
        guard isFormValid else {
            errorMessage = "Enter a valid email address or six-digit code."
            return
        }
        
        isLoading = true
        errorMessage = nil
        
        do {
            if codeRequested {
                try await authService.verifyEmailOTP(email: email, code: code)
            } else {
                try await authService.requestEmailOTP(email: email, name: name)
                codeRequested = true
            }
        } catch {
            errorMessage = error.localizedDescription
        }
        
        isLoading = false
    }
    
    func signIn() async {
        await signUp()
    }
}
