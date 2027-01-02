import UIKit
import WebKit

/// Un seul écran : l'appli web, avec cinq services natifs (enregistrer, partager, alerte de repos, écran allumé, iCloud).
final class WebViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    private let storage = Storage()
    private let cloud = Cloud()
    private var given: String? // suivi d'iCloud donné à la page à son ouverture
    private var isListening = false
    private var missed: String? // problème d'iCloud survenu avant que la page écoute
    private var webView: WKWebView!

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Fond")

        #if DEBUG
        // Tests : partir de données connues.
        if let text = ProcessInfo.processInfo.environment["MUSCLE_DONNEES"] {
            try? storage.write(text, for: Storage.keys[0])
        }
        #endif

        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(BundleFiles(), forURLScheme: BundleFiles.scheme)
        configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "muscle")
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        webView.isInspectable = true
        #endif

        // Sous la barre d'état, qui reste sur le bleu de l'appli ; jusqu'au bord ailleurs.
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        cloud.changed = { [weak self] in self?.pass($0, problem: $1) }
        load()
    }

    /// Donne à la page le suivi enregistré avant qu'elle démarre (voir pont.js), puis l'ouvre.
    private func load() {
        let controller = webView.configuration.userContentController
        controller.removeAllUserScripts()
        guard let bridge = Bundle.main.url(forResource: "pont", withExtension: "js"),
              let script = try? String(contentsOf: bridge, encoding: .utf8),
              let saved = try? JSONEncoder().encode(storage.readAll()) else { return }
        given = cloud.text
        isListening = false
        let received = (try? JSONEncoder().encode(given)) ?? Data("null".utf8)
        controller.addUserScript(WKUserScript(
            source: "\(script)(\(String(decoding: saved, as: UTF8.self)), \(String(decoding: received, as: UTF8.self)));",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        webView.load(URLRequest(url: BundleFiles.home))
    }

    private func pass(_ text: String?, problem: String?) {
        guard isListening else { return missed = problem ?? missed }
        webView.callAsyncJavaScript(
            "window.dispatchEvent(new CustomEvent('muscle-nuage', { detail: { texte, raison } }))",
            arguments: ["texte": text as Any? ?? NSNull(), "raison": problem as Any? ?? NSNull()], in: nil, in: .page)
    }

    // Arrivé d'iCloud pendant l'ouverture de la page, avant qu'elle écoute.
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isListening = true
        if missed != nil || cloud.text != given { pass(cloud.text, problem: missed) }
        missed = nil
    }

    // iOS a fermé la page pour libérer de la mémoire : on la rouvre avec le dernier suivi.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        UIApplication.shared.isIdleTimerDisabled = false // la page le redemande si une séance est en cours
        load()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.request.url?.scheme == BundleFiles.scheme ? .allow : .cancel
    }

    // MARK: Messages de la page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let body = message.body as? [String: Any], let action = body["action"] as? String else { return (nil, "message inconnu") }
        do {
            switch action {
            case "enregistrer":
                guard let key = body["cle"] as? String, let text = body["texte"] as? String else { return (nil, "message incomplet") }
                try storage.write(text, for: key)
            case "effacer":
                guard let key = body["cle"] as? String else { return (nil, "message incomplet") }
                try storage.remove(key)
            case "partager":
                guard let name = body["nom"] as? String, let text = body["texte"] as? String else { return (nil, "message incomplet") }
                try share(text, named: name)
            case "nuage":
                guard let text = body["texte"] as? String else { return (nil, "message incomplet") }
                cloud.write(text)
            case "repos":
                let date = (body["fin"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) }
                await RestAlert.shared.schedule(at: date)
            case "eveil":
                // Pendant une séance : l'iPhone ne se verrouille pas tout seul.
                UIApplication.shared.isIdleTimerDisabled = body["oui"] as? Bool ?? false
            default:
                return (nil, "message inconnu")
            }
            return (true, nil)
        } catch {
            return (nil, error.localizedDescription)
        }
    }

    private func share(_ text: String, named name: String) throws {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
        try Data(text.utf8).write(to: file, options: .atomic)
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        // iPad : la feuille part du milieu de l'écran.
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
        sheet.popoverPresentationController?.permittedArrowDirections = []
        present(sheet, animated: true)
    }
}
