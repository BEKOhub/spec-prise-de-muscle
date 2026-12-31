import XCTest

final class MuscleUITests: XCTestCase {
    private let app = XCUIApplication()
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() {
        continueAfterFailure = false
    }

    /// Ouvre l'appli au premier jour du programme, sans rien de noté (`fresh`), ou telle qu'elle a été laissée.
    private func open(fresh: Bool) {
        app.launchEnvironment = [:]
        if fresh {
            let day = DateFormatter()
            day.locale = Locale(identifier: "en_US_POSIX")
            day.dateFormat = "yyyy-MM-dd"
            // Le jour de repos est hier : quel que soit le jour du test, il y a une séance aujourd'hui.
            let today = Calendar(identifier: .gregorian).component(.weekday, from: Date()) - 1 // 0 = dimanche
            let training = (0...6).filter { $0 != (today + 6) % 7 }
            app.launchEnvironment["MUSCLE_DONNEES"] = """
            {"version":1,"days":{},"sessions":[],"plan":{"days":\(training)},"profile":{"startDate":"\(day.string(from: Date()))","startChosen":true,"confirmed":true}}
            """
        }
        app.launch()
    }

    private func button(_ start: String) -> XCUIElement {
        app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", start)).firstMatch
    }

    private func text(_ part: String) -> XCUIElement {
        app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
    }

    /// Le premier lancement sur un simulateur neuf est lent : 60 s, et le temps réel est écrit dans le journal.
    private func assertAppears(_ element: XCUIElement, _ name: String, within seconds: TimeInterval = 60) {
        let start = Date()
        if element.waitForExistence(timeout: seconds) {
            print("Écran : « \(name) » après \(Int(Date().timeIntervalSince(start).rounded())) s")
        } else {
            capture("echec")
            XCTFail("\(name) absent. Écran : \(app.debugDescription.prefix(6000))")
        }
    }

    private func capture(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    func testSeanceGardeeEtAlerteDeRepos() {
        open(fresh: true)
        assertAppears(button("Commencer la séance"), "Commencer la séance")
        assertAppears(text("Push A"), "Push A")
        capture("1-aujourdhui")

        button("Commencer la séance").tap()
        assertAppears(button("Valider la série 1"), "Valider la série 1")
        sleep(3) // l'animation 3D se charge
        capture("2-seance")
        button("Valider la série 1").tap()

        // Premier repos : l'autorisation est demandée.
        let allow = springboard.alerts.buttons.element(boundBy: 1)
        XCTAssertTrue(allow.waitForExistence(timeout: 20), "autorisation des notifications non demandée")
        allow.tap()
        assertAppears(button("Passer"), "Passer")
        capture("3-repos")

        // Fermée puis rouverte : la série et le chrono sont toujours là.
        app.terminate()
        open(fresh: false)
        assertAppears(button("Passer"), "chrono après réouverture")
        app.webViews.buttons["Séance"].firstMatch.tap()
        assertAppears(button("Valider la série 2"), "Valider la série 2 après réouverture")

        // Appli quittée : l'iPhone prévient à la fin du repos (2 min 30).
        XCUIDevice.shared.press(.home)
        let alert = springboard.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Repos terminé")).firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 180), "pas d'alerte à la fin du repos")
        capture("4-alerte")
    }

    func testExportEtReglages() {
        open(fresh: true)
        assertAppears(button("Commencer la séance"), "Commencer la séance")
        XCTAssertFalse(app.webViews.staticTexts["Installer l'appli sur l'écran d'accueil"].exists)
        app.webViews.buttons["Progrès"].firstMatch.tap()
        assertAppears(text("Score de la semaine"), "écran Progrès")
        sleep(1)
        capture("5-progres")
        button("Réglages").tap()
        assertAppears(button("Exporter mes données"), "Exporter mes données")
        button("Exporter mes données").tap()
        let sheet = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "-export")).firstMatch
        XCTAssertTrue(sheet.waitForExistence(timeout: 20), "feuille de partage absente")
        sleep(1)
        capture("6-partage")
    }

    func testPaysage() {
        open(fresh: true)
        assertAppears(button("Commencer la séance"), "Commencer la séance")
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(2)
        capture("7-paysage")
        XCUIDevice.shared.orientation = .portrait
    }
}
