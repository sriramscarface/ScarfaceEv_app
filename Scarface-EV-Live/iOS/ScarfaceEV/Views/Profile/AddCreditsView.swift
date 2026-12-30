import SwiftUI

struct AddCreditsView: View {
    @EnvironmentObject var authService: AuthService
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationView {
            VStack(spacing: 20) {
                Image(systemName: "bolt.circle.fill")
                    .font(.system(size: 52))
                    .foregroundColor(Constants.Colors.primary)

                Text("Wallet")
                    .font(.title.bold())
                    .foregroundColor(.primary)

                HStack {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Green Credits")
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                        Text("\(authService.currentUser?.greenCredits ?? 0)")
                            .font(.largeTitle.bold())
                            .foregroundColor(.primary)
                    }
                    Spacer()
                    Image(systemName: "leaf.fill")
                        .font(.title)
                        .foregroundColor(Constants.Colors.primary)
                }
                .padding()
                .background(Constants.Colors.cardBackground)
                .clipShape(RoundedRectangle(cornerRadius: 16))

                Text("Credit purchases, payment methods and transaction history are unavailable because a payment gateway is not connected.")
                    .font(.body)
                    .foregroundColor(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding()
                    .background(Constants.Colors.cardBackground)
                    .clipShape(RoundedRectangle(cornerRadius: 16))

                Spacer()
            }
            .padding()
            .background(Constants.Colors.background.ignoresSafeArea())
            .navigationTitle("Wallet")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button("Done") {
                        dismiss()
                    }
                    .foregroundColor(Constants.Colors.primary)
                }
            }
        }
    }
}
