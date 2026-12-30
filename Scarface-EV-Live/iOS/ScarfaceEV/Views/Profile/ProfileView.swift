import SwiftUI
import Combine
import UIKit

struct ProfileView: View {
    @EnvironmentObject var authService: AuthService
    @State private var showSignOutAlert = false
    @State private var showImagePicker = false
    @State private var selectedImage: UIImage?
    @State private var isUploadingImage = false
    @State private var showAddCredits = false
    @State private var showUploadError = false
    @State private var uploadErrorMessage = ""

    var body: some View {
        NavigationView {
            List {
                // User Info Section
                Section {
                    VStack(spacing: 16) {
                        HStack(spacing: 16) {
                            // Profile Image
                            ZStack(alignment: .bottomTrailing) {
                                if let profileImageURL = authService.currentUser?.profileImageURL,
                                   !profileImageURL.isEmpty {
                                    AsyncImage(url: BackendService.shared.url(for: profileImageURL)) { image in
                                        image
                                            .resizable()
                                            .scaledToFill()
                                    } placeholder: {
                                        profileInitialsView
                                    }
                                    .frame(width: 80, height: 80)
                                    .clipShape(Circle())
                                } else {
                                    profileInitialsView
                                }

                                // Camera icon overlay
                                if !isUploadingImage {
                                    Button(action: { showImagePicker = true }) {
                                        ZStack {
                                            Circle()
                                                .fill(Constants.Colors.primary)
                                                .frame(width: 28, height: 28)

                                            Image(systemName: "camera.fill")
                                                .font(.caption)
                                                .foregroundColor(.white)
                                        }
                                    }
                                    .offset(x: -2, y: -2)
                                } else {
                                    ProgressView()
                                        .tint(.white)
                                        .padding(6)
                                        .background(Circle().fill(Constants.Colors.primary))
                                        .offset(x: -2, y: -2)
                                }
                            }

                            VStack(alignment: .leading, spacing: 4) {
                                Text(authService.currentUser?.name ?? "User")
                                    .font(.title2.bold())
                                    .foregroundColor(.primary)

                                Button(action: { showImagePicker = true }) {
                                    Text(authService.currentUser?.profileImageURL != nil ? "Change Photo" : "Add Photo")
                                        .font(.caption)
                                        .foregroundColor(Constants.Colors.primary)
                                }
                                .disabled(isUploadingImage)
                            }
                        }
                    }
                    .padding(.vertical, 8)
                }
                
                // Credits Section
                Section(header: Text("Green Credits")) {
                    HStack {
                        Image(systemName: "leaf.fill")
                            .foregroundColor(Constants.Colors.primary)
                        Text("Balance")
                        Spacer()
                        Text("\(authService.currentUser?.greenCredits ?? 0)")
                            .font(.headline)
                            .foregroundColor(Constants.Colors.primary)
                    }
                    
                    Button(action: { showAddCredits = true }) {
                        HStack {
                            Image(systemName: "creditcard")
                            Text("Wallet availability")
                        }
                    }
                }
                
                // Settings Section
                Section(header: Text("Settings")) {
                    NavigationLink(destination: AccountSettingsView()) {
                        Label("Account", systemImage: "person.circle")
                    }

                    NavigationLink(destination: PrivacySettingsView()) {
                        Label("Privacy", systemImage: "lock.shield")
                    }

                    NavigationLink(destination: PastRequestsView()) {
                        Label("Past Requests", systemImage: "clock.arrow.circlepath")
                    }
                }

                // About Section
                Section(header: Text("About")) {
                    NavigationLink(destination: AboutView()) {
                        Label("About Scarface EV", systemImage: "info.circle")
                    }
                }

                // Sign Out Section
                Section {
                    Button(action: { showSignOutAlert = true }) {
                        HStack {
                            Spacer()
                            Text("Sign Out")
                                .foregroundColor(Constants.Colors.error)
                            Spacer()
                        }
                    }
                }
            }
            .navigationTitle("Profile")
            .alert("Sign Out", isPresented: $showSignOutAlert) {
                Button("Cancel", role: .cancel) {}
                Button("Sign Out", role: .destructive) {
                    signOut()
                }
            } message: {
                Text("Are you sure you want to sign out?")
            }
            .sheet(isPresented: $showImagePicker) {
                ImagePicker(selectedImage: $selectedImage)
            }
            .sheet(isPresented: $showAddCredits) {
                AddCreditsView()
                    .environmentObject(authService)
            }
            .onChange(of: selectedImage) { _, newImage in
                if let image = newImage {
                    uploadProfileImage(image)
                }
            }
            .alert("Action Failed", isPresented: $showUploadError) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(uploadErrorMessage)
            }
        }
    }

    private var profileInitialsView: some View {
        Circle()
            .fill(Constants.Colors.primary.opacity(0.2))
            .frame(width: 80, height: 80)
            .overlay(
                Text(initials)
                    .font(.title.bold())
                    .foregroundColor(Constants.Colors.primary)
            )
    }

    private var initials: String {
        guard let name = authService.currentUser?.name else { return "?" }
        let components = name.components(separatedBy: " ")
        let firstInitial = components.first?.first.map(String.init) ?? ""
        let lastInitial = components.count > 1 ? components.last?.first.map(String.init) ?? "" : ""
        return (firstInitial + lastInitial).uppercased()
    }
    
    private func signOut() {
        authService.signOut()
    }

    private func uploadProfileImage(_ image: UIImage) {
        guard let userId = authService.currentUser?.id else { return }

        isUploadingImage = true

        Task {
            do {
                let imageURL = try await BackendService.shared.uploadProfileImage(
                    userId: userId,
                    image: image
                )

                // Update user profile with image URL
                try await authService.updateUserProfile(profileImageURL: imageURL)

                await MainActor.run {
                    isUploadingImage = false
                    selectedImage = nil
                }
            } catch {
                await MainActor.run {
                    isUploadingImage = false
                    selectedImage = nil
                    uploadErrorMessage = "Could not upload your photo: \(error.localizedDescription)"
                    showUploadError = true
                }
            }
        }
    }
}
