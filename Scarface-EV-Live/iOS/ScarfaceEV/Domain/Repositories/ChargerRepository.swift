import Combine

@MainActor
class ChargerRepository: ObservableObject {
    @Published var chargers: [Charger] = []
    @Published var myChargers: [Charger] = []
    
    private let backend = BackendDataService.shared
    private var chargersListener: ListenerRegistration?
    private var hostChargersListener: ListenerRegistration?
    
    func loadAvailableChargers() {
        chargersListener = backend.listenToAvailableChargers { [weak self] chargers in
            self?.chargers = chargers
        }
    }
    
    /// Poll the API for host chargers so the list stays current.
    func listenToMyChargers(hostId: String) {
        hostChargersListener?.remove()
        hostChargersListener = backend.listenToHostChargers(hostId: hostId) { [weak self] chargers in
            DispatchQueue.main.async {
                self?.myChargers = chargers
            }
        }
    }
    
    func stopListeningToMyChargers() {
        hostChargersListener?.remove()
        hostChargersListener = nil
    }
    
    func createCharger(_ charger: Charger) async throws -> String {
        return try await backend.saveCharger(charger)
    }
    
    func updateCharger(_ charger: Charger) async throws {
        try await backend.updateCharger(charger)
    }
    
    func deleteCharger(id: String) async throws {
        try await backend.deleteCharger(id: id)
    }
    
    deinit {
        chargersListener?.remove()
        hostChargersListener?.remove()
    }
}

