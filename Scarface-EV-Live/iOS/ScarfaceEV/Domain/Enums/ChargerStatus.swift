import SwiftUI

enum ChargerStatus: String, Codable {
    case available = "available"
    case inUse = "in_use"
    case offline = "offline"
    
    var color: Color {
        switch self {
        case .available: return Constants.Colors.success
        case .inUse: return Constants.Colors.warning
        case .offline: return Constants.Colors.error
        }
    }
}

