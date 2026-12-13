import XCTest

final class BeautyBossUITests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    func testFreeDemoFlow() {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.staticTexts["BeautyBoss"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["Demo preview — no real AI requests, accounts or payments."].exists)
        let caption = app.buttons["tool-caption"]
        XCTAssertTrue(caption.exists && caption.isEnabled)
        caption.tap()
        let sample = app.buttons["Show sample"]
        XCTAssertTrue(sample.waitForExistence(timeout: 5))
        sample.tap()
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "A little self-care")).firstMatch.waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Share"].exists)
        XCTAssertFalse(app.buttons["Save example"].exists)
        app.buttons["Done"].tap()
        let promo = app.buttons["tool-promo"]
        XCTAssertTrue(promo.waitForExistence(timeout: 5))
        promo.tap()
        XCTAssertTrue(app.buttons["Show sample"].waitForExistence(timeout: 5))
        app.buttons["Done"].tap()
    }

    func testProDemoAndHistory() {
        let app = XCUIApplication()
        app.launch()
        let calendar = app.buttons["tool-calendar"]
        if !calendar.isHittable { app.swipeUp() }
        XCTAssertTrue(calendar.waitForExistence(timeout: 5))
        XCTAssertFalse(calendar.isEnabled)
        app.tabBars.buttons["Settings"].tap()
        let toggle = app.buttons["preview-pro"]
        XCTAssertTrue(toggle.waitForExistence(timeout: 5))
        toggle.tap()
        let enabledStatus = app.staticTexts["preview-status"]
        XCTAssertTrue(enabledStatus.waitForExistence(timeout: 5))
        XCTAssertEqual(enabledStatus.label, "Pro demo enabled")
        app.tabBars.buttons["Create"].tap()
        if !calendar.isHittable { app.swipeUp() }
        XCTAssertTrue(calendar.waitForExistence(timeout: 5))
        let enabled = NSPredicate(format: "enabled == true")
        expectation(for: enabled, evaluatedWith: calendar)
        waitForExpectations(timeout: 10)
        XCTAssertTrue(calendar.isEnabled)
        calendar.tap()
        app.buttons["Show sample"].tap()
        let save = app.buttons["Save example"]
        XCTAssertTrue(save.waitForExistence(timeout: 5))
        save.tap()
        XCTAssertTrue(app.buttons["Saved"].exists)
        app.buttons["Done"].tap()
        app.tabBars.buttons["Creations"].tap()
        XCTAssertTrue(app.staticTexts["Marketing Calendar"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Share example"].exists)
        app.tabBars.buttons["Settings"].tap()
        app.buttons["Clear demo creations"].tap()
        app.tabBars.buttons["Creations"].tap()
        XCTAssertTrue(app.staticTexts["No saved examples"].waitForExistence(timeout: 5))
    }
}
