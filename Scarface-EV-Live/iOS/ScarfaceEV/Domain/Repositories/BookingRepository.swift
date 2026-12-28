import Foundation
import Combine

@MainActor
class BookingRepository: ObservableObject {
    @Published var activeBooking: Booking?
    @Published var incomingRequests: [Booking] = []
    
    private let backend = BackendDataService.shared
    private var requestsListener: ListenerRegistration?
    
    func createBooking(_ booking: Booking) async throws -> String {
        return try await backend.createBooking(booking)
    }
    
    func acceptBooking(_ booking: Booking) async throws {
        var updated = booking
        updated.status = .accepted
        updated.acceptedAt = Timestamp()
        try await backend.updateBooking(updated)

        // Credit host when they accept (host is the authenticated user here)
        // Driver debit happens on driver's side via BookingViewModel.handleBookingAccepted()
        // Keep host crediting separate from the driver's debit after acceptance.
        if let creditsUsed = booking.creditsUsed {
            try await backend.updateUserCredits(
                userId: booking.hostId,
                creditsChange: creditsUsed
            )
        }

        await MainActor.run {
            self.activeBooking = updated
        }
    }
    
    func declineBooking(_ booking: Booking) async throws {
        var updated = booking
        updated.status = .declined
        try await backend.updateBooking(updated)
    }
    
    func updateBooking(_ booking: Booking) async throws {
        try await backend.updateBooking(booking)
        
        await MainActor.run {
            if self.activeBooking?.id == booking.id {
                self.activeBooking = booking
            }
        }
    }
    
    func listenToIncomingRequests(hostId: String) {
        requestsListener?.remove()
        requestsListener = backend.listenToIncomingRequests(hostId: hostId) { [weak self] bookings in
            DispatchQueue.main.async {
                self?.incomingRequests = bookings
            }
        }
    }
    
    deinit {
        requestsListener?.remove()
    }
}
