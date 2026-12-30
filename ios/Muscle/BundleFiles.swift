import UniformTypeIdentifiers
import WebKit

/// Sert les fichiers de l'appli web copiés dans l'appli (dossier « web »), à l'adresse muscle://app/.
/// Une page ouverte par file:// ne peut pas charger de modules JavaScript.
final class BundleFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "muscle"
    static let home = URL(string: "muscle://app/index.html")!

    private let root = Bundle.main.bundleURL.appendingPathComponent("web", isDirectory: true).standardizedFileURL
    private let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "png": "image/png"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        let inside = file.path.hasPrefix(root.path + "/")
        let data = inside ? try? Data(contentsOf: file) : nil
        let type = types[file.pathExtension] ?? UTType(filenameExtension: file.pathExtension)?.preferredMIMEType
        let response = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": type ?? "application/octet-stream",
            "Content-Length": String(data?.count ?? 0),
            "Cache-Control": "no-store",
        ])!
        task.didReceive(response)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
