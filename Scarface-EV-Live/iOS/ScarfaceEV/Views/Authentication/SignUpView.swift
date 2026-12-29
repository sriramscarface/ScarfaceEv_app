import SwiftUI

struct SignUpView: View {
    @EnvironmentObject var authService: AuthService
    @State private var isSignUpMode = true
    @State private var email = ""
    @State private var name = ""
    @State private var code = ""
    @State private var codeRequested = false
    @State private var isLoading = false
    @State private var errorMessage: String?
    
    private var isFormValid: Bool {
        email.contains("@") && (!codeRequested || code.count == 6)
    }
    
    var body: some View {
        VStack(spacing: 24) {
            // Logo
            Image(systemName: "bolt.fill")
                .font(.system(size: 60))
                .foregroundColor(Constants.Colors.primary)
            
            Text("Scarface EV")
                .font(.system(size: 32, weight: .bold))
            
            Text(isSignUpMode ? "Share chargers. Drive green." : "Welcome back!")
                .font(.subheadline)
                .foregroundColor(.secondary)
            
            Spacer()
            
            // Form
            VStack(spacing: 16) {
                if isSignUpMode {
                    CustomTextField(
                        title: "Name",
                        placeholder: "Enter your name",
                        text: $name
                    )
                }
                
                CustomTextField(
                    title: "Email",
                    placeholder: "Enter your email",
                    text: $email,
                    keyboardType: .emailAddress
                )
                
                if codeRequested {
                    CustomTextField(
                        title: "Verification code",
                        placeholder: "Enter the 6-digit code",
                        text: $code,
                        keyboardType: .numberPad
                    )
                }
                
                if let error = errorMessage {
                    Text(error)
                        .font(.caption)
                        .foregroundColor(Constants.Colors.error)
                }
                
                PrimaryButton(
                    title: codeRequested ? "Verify code" : "Send verification code",
                    action: {
                        Task {
                            await continueWithOTP()
                        }
                    },
                    isLoading: isLoading,
                    isDisabled: !isFormValid
                )
            }
            
            Spacer()
            
            HStack {
                Text(isSignUpMode ? "Already have an account?" : "Don't have an account?")
                    .foregroundColor(.secondary)
                Button(isSignUpMode ? "Sign In" : "Sign Up") {
                    isSignUpMode.toggle()
                    codeRequested = false
                    code = ""
                    errorMessage = nil
                }
                .foregroundColor(Constants.Colors.primary)
            }
            .font(.subheadline)
        }
        .padding(24)
        .onAppear {
            if let authError = authService.authError {
                errorMessage = authError
            }
        }
    }
    
    private func continueWithOTP() async {
        guard isFormValid else {
            errorMessage = codeRequested ? "Enter the six-digit code." : "Enter a valid email address."
            return
        }
        
        isLoading = true
        errorMessage = nil
        
        do {
            if codeRequested {
                try await authService.verifyEmailOTP(email: email, code: code)
            } else {
                try await authService.requestEmailOTP(email: email, name: isSignUpMode ? name : "")
                codeRequested = true
            }
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}
