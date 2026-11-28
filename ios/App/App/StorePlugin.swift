import UIKit
import StoreKit
import Capacitor
#if canImport(DeclaredAgeRange)
import DeclaredAgeRange
#endif

/// The Thirteenth Hour (ship round 9). The game's own screen: Capacitor's, plus our one small plugin.
class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(StorePlugin())
    }
}

/// The two things the game needs from the App Store.
///
/// 1. THE AGE RANGE. Some places (several US states) make app stores pass a player's age range to every app, and make
///    every app ask for it. The game is the same for every age and keeps nothing, so the answer is asked for once at
///    start and then dropped: never saved, never sent anywhere, never given to the page. It is only asked where Apple
///    says the law requires it (`isEligibleForAgeFeatures`, iOS 26.2 and later), so nobody else ever sees the
///    system's sheet. One word about how the asking went is kept in memory for the tests.
/// 2. A RATING. Apple's own rating card. The page only calls this from the grown-ups' page, after its grown-up check.
@objc(StorePlugin)
public class StorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StorePlugin"
    public let jsName = "Store"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "review", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "age", returnType: CAPPluginReturnPromise)
    ]

    private var ageState = "waiting"

    override public func load() {
        // a few seconds after the app opens, so that anything the system wants to show comes up over the title
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak self] in
            self?.askAge()
        }
    }

    private func askAge() {
        #if canImport(DeclaredAgeRange)
        if #available(iOS 26.2, *) {
            Task { @MainActor in
                do {
                    let needed = try await AgeRangeService.shared.isEligibleForAgeFeatures
                    guard needed else {
                        self.ageState = "none"      // no such law where this player is: nothing is asked
                        return
                    }
                    guard let screen = self.bridge?.viewController else {
                        self.ageState = "off"
                        return
                    }
                    self.ageState = "asked"
                    let answer = try await AgeRangeService.shared.requestAgeRange(ageGates: 13, 16, 18, in: screen)
                    switch answer {
                    case .sharing:
                        self.ageState = "shared"    // read by nobody, kept nowhere
                    case .declinedSharing:
                        self.ageState = "declined"
                    @unknown default:
                        self.ageState = "asked"
                    }
                } catch {
                    self.ageState = "off"
                }
            }
            return
        }
        #endif
        ageState = "none"
    }

    /// One word about how the asking went. Never an age.
    @objc func age(_ call: CAPPluginCall) {
        call.resolve(["state": ageState])
    }

    @objc func review(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else {
                call.resolve(["how": ""])
                return
            }
            if #available(iOS 16.0, *) {
                AppStore.requestReview(in: scene)
            } else {
                SKStoreReviewController.requestReview(in: scene)
            }
            call.resolve(["how": "asked"])
        }
    }
}
