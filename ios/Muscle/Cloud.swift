import UIKit

/// Le suivi dans iCloud, le même pour tous les appareils d'un compte Apple. La réunion des changements est dans js/sync.js.
final class Cloud {
    private static let key = "suivi"
    private let store = NSUbiquitousKeyValueStore.default

    /// Le suivi reçu et, s'il y a lieu, un problème : « compte » (autre compte iCloud) ou « place ».
    var changed: ((_ text: String?, _ problem: String?) -> Void)?

    var text: String? { store.string(forKey: Self.key) }

    init() {
        let center = NotificationCenter.default
        center.addObserver(forName: NSUbiquitousKeyValueStore.didChangeExternallyNotification, object: store, queue: .main) { [weak self] note in
            guard let self else { return }
            switch note.userInfo?[NSUbiquitousKeyValueStoreChangeReasonKey] as? Int {
            case NSUbiquitousKeyValueStoreAccountChange: changed?(text, "compte")
            case NSUbiquitousKeyValueStoreQuotaViolationChange: changed?(text, "place")
            default: changed?(text, nil)
            }
        }
        // Retour dans l'appli : prendre ce qui est arrivé entre-temps.
        center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            store.synchronize()
            changed?(text, nil)
        }
        store.synchronize()

        #if DEBUG
        // Tests : un suivi qui arrive d'un autre appareil, appli ouverte.
        if let received = ProcessInfo.processInfo.environment["MUSCLE_NUAGE"] {
            DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in self?.changed?(received, nil) }
        }
        #endif
    }

    func write(_ text: String) {
        store.set(text, forKey: Self.key)
    }
}
