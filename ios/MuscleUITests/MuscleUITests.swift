import XCTest

final class MuscleUITests: XCTestCase {
    private let app = XCUIApplication()
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() {
        continueAfterFailure = false
    }

    /// Ouvre l'appli au premier jour du programme, sans rien de noté (`fresh`), ou telle qu'elle a été laissée.
    /// `text` : taille de texte choisie dans iOS.
    /// `cloud` : suivi d'un autre appareil, reçu d'iCloud 8 s après l'ouverture.
    private func open(fresh: Bool, text: UIContentSizeCategory = .large, cloud: String? = nil) {
        app.launchEnvironment = [:]
        app.launchEnvironment["MUSCLE_NUAGE"] = cloud
        app.launchArguments = ["-UIPreferredContentSizeCategoryName", text.rawValue]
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

    /// Le simulateur n'a pas de compte iCloud : l'arrivée est simulée, la suite est celle de l'appli.
    func testSuiviRecuParICloud() {
        let time = Int(Date().timeIntervalSince1970 * 1000) + 60_000
        open(fresh: true, cloud: """
        {"format":1,"device":"autre","known":["autre"],"items":{"p/confirmed":[1,true],"d/2027-01-01/weightKg":[\(time),73.4],\
        "s/2027-01-01/push-a/0":[\(time),true],"s/2027-01-01/push-a/0/finie":[\(time),true],\
        "s/2027-01-01/push-a/0/dc-halteres":[\(time),{"sets":[[22.5,8]]}]}}
        """)
        assertAppears(text("mis à jour par iCloud"), "Suivi mis à jour par iCloud")
        button("Progrès").tap()
        assertAppears(button("Réglages"), "Réglages")
        button("Réglages").tap()
        let choice = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Synchroniser avec iCloud'")).firstMatch
        assertAppears(choice, "Synchroniser avec iCloud")
        assertAppears(text("Dernier changement reçu"), "Dernier changement reçu")
        capture("8-icloud")

        // Fermée puis rouverte : le suivi reçu est enregistré sur l'appareil.
        app.terminate()
        open(fresh: false)
        assertAppears(button("Progrès"), "Progrès")
        button("Progrès").tap()
        assertAppears(text("22,5"), "22,5 kg au développé couché")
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
        app.webViews.buttons["Séances"].firstMatch.tap()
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
        XCTAssertTrue(sheet.waitForExistence(timeout: 60), "feuille de partage absente")
        sleep(1)
        capture("6-partage")
    }

    /// Une personne qui installe l'appli commence en semaine 1, quel que soit le jour.
    func testPremiereOuverture() {
        app.launchEnvironment = ["MUSCLE_DONNEES": #"{"version":1,"days":{},"sessions":[]}"#]
        app.launch()
        assertAppears(text("Bienvenue"), "Bienvenue")
        assertAppears(text("Tu commences quand"), "Tu commences quand ?")
        capture("8-bienvenue")
        // En bas du formulaire : il faut parfois faire défiler.
        if !button("C'est bon").isHittable { app.webViews.firstMatch.swipeUp() }
        button("C'est bon").tap()
        assertAppears(text("Semaine 1"), "Semaine 1")
    }

    /// Le texte suit la taille choisie dans iOS, et rien ne sort de l'écran.
    func testGrandTexte() {
        open(fresh: true)
        assertAppears(button("Commencer la séance"), "Commencer la séance")
        let normal = button("Commencer la séance").frame.height
        app.terminate()
        open(fresh: false, text: .accessibilityLarge)
        assertAppears(button("Commencer la séance"), "Commencer la séance en grand texte")
        let large = button("Commencer la séance").frame.height
        print("Écran : bouton de \(Int(normal)) pt, \(Int(large)) pt en grand texte")
        capture("9-grand-texte")
        XCTAssertGreaterThan(large, normal * 1.5, "le texte ne suit pas la taille choisie dans iOS")
        let width = app.frame.width
        for element in app.webViews.staticTexts.allElementsBoundByIndex where element.frame.width > 0 {
            XCTAssertLessThanOrEqual(element.frame.maxX, width + 1, "« \(element.label) » sort de l'écran")
        }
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
