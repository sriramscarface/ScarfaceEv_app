import SwiftUI

struct VerifiedBadge: View {
    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: "checkmark.seal.fill")
                .font(.caption)
            Text("Verified")
                .font(.caption.weight(.medium))
        }
        .foregroundColor(Constants.Colors.primary)
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .background(Constants.Colors.primary.opacity(0.1))
        .cornerRadius(6)
    }
}

