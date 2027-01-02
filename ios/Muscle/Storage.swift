import Foundation

/// Le suivi, dans un fichier de l'appli : iOS ne l'efface pas tout seul, et il fait partie de la sauvegarde de l'iPhone.
struct Storage {
    static let keys = ["muscle-5-semaines", "muscle-5-semaines-illisible", "muscle-5-semaines-icloud"]

    private let folder = URL.applicationSupportDirectory.appendingPathComponent("Suivi", isDirectory: true)

    private func file(_ key: String) -> URL { folder.appendingPathComponent("\(key).json") }

    func readAll() -> [String: String] {
        var saved: [String: String] = [:]
        for key in Self.keys where FileManager.default.fileExists(atPath: file(key).path) {
            do {
                saved[key] = try String(contentsOf: file(key), encoding: .utf8)
            } catch {
                // Fichier illisible : mis de côté, pour ne pas être écrasé au prochain enregistrement.
                let aside = folder.appendingPathComponent("\(key)-\(Int(Date().timeIntervalSince1970)).illisible")
                try? FileManager.default.moveItem(at: file(key), to: aside)
            }
        }
        return saved
    }

    func write(_ text: String, for key: String) throws {
        guard Self.keys.contains(key) else { throw CocoaError(.fileWriteInvalidFileName) }
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try Data(text.utf8).write(to: file(key), options: .atomic)
    }

    func remove(_ key: String) throws {
        guard Self.keys.contains(key), FileManager.default.fileExists(atPath: file(key).path) else { return }
        try FileManager.default.removeItem(at: file(key))
    }
}
