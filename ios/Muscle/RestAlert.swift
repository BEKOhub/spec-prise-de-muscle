import UIKit
import UserNotifications

/// Prévient à la fin du repos, même quand l'iPhone est verrouillé.
final class RestAlert: NSObject, UNUserNotificationCenterDelegate {
    static let shared = RestAlert()

    private let center = UNUserNotificationCenter.current()
    private let id = "repos"
    private var wanted: Date?

    /// `nil` annule l'alerte. L'autorisation est demandée au premier repos lancé.
    @MainActor
    func schedule(at date: Date?) async {
        wanted = date
        center.removePendingNotificationRequests(withIdentifiers: [id])
        center.removeDeliveredNotifications(withIdentifiers: [id])
        guard let date, date.timeIntervalSinceNow > 0 else { return }
        guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else { return }
        // Le repos a pu être passé ou relancé pendant la question.
        guard wanted == date, date.timeIntervalSinceNow > 0 else { return }

        let content = UNMutableNotificationContent()
        content.title = "C'est reparti"
        content.body = "Repos terminé."
        content.sound = .default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: date.timeIntervalSinceNow, repeats: false)
        try? await center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }

    // Appli à l'écran : elle affiche déjà la fin du repos, il ne manque que le son et la vibration.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        DispatchQueue.main.async { UINotificationFeedbackGenerator().notificationOccurred(.success) }
        done([.sound])
    }
}
