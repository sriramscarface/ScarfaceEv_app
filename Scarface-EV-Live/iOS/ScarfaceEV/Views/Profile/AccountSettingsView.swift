import SwiftUI
import UIKit

struct AccountSettingsView: View {
    @EnvironmentObject var authService: AuthService
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var email = ""
    @State private var showImagePicker = false
    @State private var selectedImage: UIImage?
    @State private var isUploadingImage = false
    @State private var isSaving = false
    @State private var showDeleteConfirmation = false
    @State private var showError = false
    @State private var errorMessage = ""

    var body: some View {
        List {
            Section("Profile") {
                HStack(spacing: 16) {
                    profileImage
                    Button(authService.currentUser?.profileImageURL == nil ? "Add Photo" : "Change Photo") {
                        showImagePicker = true
                    }
                    .disabled(isUploadingImage)
                }
                .padding(.vertical, 8)
            }

            Section {
                TextField("Full Name", text: $name)
                    .textContentType(.name)
                    .textInputAutocapitalization(.words)
                Text(email)
                    .foregroundStyle(.secondary)
            } header: {
                Text("Personal Information")
            } footer: {
                Text("Sign-in uses email verification codes. Email address cannot be changed here.")
            }

            Section("Danger Zone") {
                Button("Delete Account", role: .destructive) {
                    showDeleteConfirmation = true
                }
            } footer: {
                Text("Deleting your account permanently removes its profile, chargers, bookings, and credits.")
            }
        }
        .navigationTitle("Account Settings")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .navigationBarTrailing) {
                Button {
                    saveChanges()
                } label: {
                    if isSaving { ProgressView().tint(Constants.Colors.primary) }
                    else { Text("Save").fontWeight(.semibold) }
                }
                .disabled(isSaving)
            }
        }
        .onAppear(perform: loadUserData)
        .sheet(isPresented: $showImagePicker) {
            ImagePicker(selectedImage: $selectedImage)
        }
        .onChange(of: selectedImage) { _, image in
            if let image { uploadProfileImage(image) }
        }
        .confirmationDialog(
            "Delete your account permanently?",
            isPresented: $showDeleteConfirmation,
            titleVisibility: .visible
        ) {
            Button("Delete Account", role: .destructive, action: deleteAccount)
        } message: {
            Text("This action cannot be undone.")
        }
        .alert("Account Settings", isPresented: $showError) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(errorMessage)
        }
    }

    @ViewBuilder
    private var profileImage: some View {
        if let value = authService.currentUser?.profileImageURL {
            let imageURL = BackendService.shared.url(for: value)
            AsyncImage(url: imageURL) { image in
                image.resizable().scaledToFill()
            } placeholder: {
                initialsView
            }
            .frame(width: 72, height: 72)
            .clipShape(Circle())
        } else {
            initialsView
        }
    }

    private var initialsView: some View {
        Circle()
            .fill(Constants.Colors.primary.opacity(0.2))
            .frame(width: 72, height: 72)
            .overlay(Text(initials).font(.title.bold()).foregroundStyle(Constants.Colors.primary))
    }

    private var initials: String {
        let pieces = (authService.currentUser?.name ?? "").split(separator: " ")
        return pieces.prefix(2).compactMap(\.first).map(String.init).joined().uppercased()
    }

    private func loadUserData() {
        guard let user = authService.currentUser else { return }
        name = user.name
        email = user.email
    }

    private func saveChanges() {
        guard name != authService.currentUser?.name else {
            dismiss()
            return
        }
        isSaving = true
        Task {
            do {
                try await authService.updateUserProfile(name: name)
                dismiss()
            } catch {
                errorMessage = error.localizedDescription
                showError = true
            }
            isSaving = false
        }
    }

    private func uploadProfileImage(_ image: UIImage) {
        guard let userId = authService.currentUser?.id else { return }
        isUploadingImage = true
        Task {
            do {
                let imageURL = try await BackendService.shared.uploadProfileImage(userId: userId, image: image)
                try await authService.updateUserProfile(profileImageURL: imageURL)
                selectedImage = nil
            } catch {
                errorMessage = error.localizedDescription
                showError = true
                selectedImage = nil
            }
            isUploadingImage = false
        }
    }

    private func deleteAccount() {
        Task {
            do {
                try await authService.deleteAccount()
                dismiss()
            } catch {
                errorMessage = error.localizedDescription
                showError = true
            }
        }
    }
}

#Preview {
    NavigationStack {
        AccountSettingsView()
            .environmentObject(AuthService())
    }
}
