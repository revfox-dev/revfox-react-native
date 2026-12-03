package com.revfox.reactnative

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import com.android.billingclient.api.Purchase
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.revfox.PurchasesCompletedBy
import com.revfox.RevFox
import com.revfox.RevFoxConfiguration
import com.revfox.RevFoxEnvironment
import com.revfox.RevFoxException
import com.revfox.RevFoxLogHandler
import com.revfox.RevFoxLogLevel
import com.revfox.RevFoxPlatformInfo
import com.revfox.RevFoxProduct
import com.revfox.RevFoxPurchaseResult
import com.revfox.RevFoxReplacementMode
import com.revfox.RevFoxSubscriptionReplacement
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.launch
import org.json.JSONException

/** Bridges `@revfox/react-native` to [RevFox]. */
class RevFoxReactNativeModule(private val reactContext: ReactApplicationContext) :
    NativeRevFoxReactNativeSpec(reactContext) {

    companion object {
        const val NAME = NativeRevFoxReactNativeSpec.NAME

        /**
         * The arguments [RevFox] was initialized with. It lives for the whole
         * process while a JavaScript reload does not, so the same call
         * arriving again is answered as a success rather than
         * `already_initialized`.
         */
        @Volatile
        private var initializedWith: Map<*, *>? = null

        /**
         * Products handed to JavaScript, by id. JavaScript only sends an id
         * back, and [RevFox.purchase] wants the product or base plan it came
         * from.
         */
        private val products = ConcurrentHashMap<String, ChannelProduct>()
    }

    // Main, as the native examples call the SDK, and a purchase shows over an
    // activity.
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var updates: Job? = null

    override fun invalidate() {
        scope.cancel()
        super.invalidate()
    }

    // region Logging

    override fun setLogLevel(level: String, promise: Promise) = respond(promise) {
        RevFox.logLevel = RevFoxLogLevel.valueOf(level)
        null
    }

    override fun setLogHandlerEnabled(enabled: Boolean, promise: Promise) = respond(promise) {
        RevFox.logHandler = if (enabled) jsLogHandler() else null
        null
    }

    private fun jsLogHandler() = RevFoxLogHandler { level, message ->
        emitOnLog(Arguments.makeNativeMap(mapOf("level" to level.name, "message" to message)))
    }

    // endregion

    // region Lifecycle and identity

    override fun initialize(configuration: ReadableMap, promise: Promise) = respond(promise) {
        initialize(configuration.toHashMap())
        null
    }

    private fun initialize(arguments: Map<String, Any?>) {
        if (RevFox.isInitialized && arguments == initializedWith) return

        // Customers report the package's version; it pins the native SDK's.
        (arguments["sdkVersion"] as String?)?.let { RevFox.setPlatformInfo(RevFoxPlatformInfo("react-native", it)) }

        RevFox.initialize(
            reactContext.applicationContext,
            RevFoxConfiguration(
                apiKey = arguments["apiKey"] as String,
                baseUrl = arguments["baseUrl"] as String,
                customerId = arguments["customerId"] as String?,
                purchasesCompletedBy = when (val finisher = arguments["transactionFinisher"] as String) {
                    "AUTOMATIC" -> PurchasesCompletedBy.REVFOX
                    "MANUAL" -> PurchasesCompletedBy.MY_APP
                    else -> throw IllegalArgumentException("Unknown transactionFinisher \"$finisher\".")
                },
                allowInsecure = arguments["allowInsecure"] as Boolean,
                showInAppMessagesAutomatically = arguments["showStoreMessagesAutomatically"] as Boolean? ?: true,
                environment = (arguments["environment"] as String?)?.let(RevFoxEnvironment::valueOf),
                consumableProductIds = (arguments["consumableProductIds"] as List<*>).map { it as String }.toSet(),
            ),
        )
        initializedWith = arguments
    }

    override fun isInitialized(promise: Promise) = respond(promise) { RevFox.isInitialized }

    override fun currentCustomerId(promise: Promise) = respond(promise) { RevFox.customerId }

    override fun currentCustomer(promise: Promise) = respond(promise) { RevFox.customer.value?.encode() }

    override fun setCustomer(id: String, promise: Promise) = respond(promise) { RevFox.setCustomer(id).encode() }

    override fun clearCustomer(promise: Promise) = respond(promise) {
        RevFox.clearCustomer()
        null
    }

    override fun startCustomerUpdates() {
        updates?.cancel()
        updates = scope.launch {
            RevFox.customer.filterNotNull().collect { emitOnCustomerUpdate(Arguments.makeNativeMap(it.encode())) }
        }
    }

    override fun stopCustomerUpdates() {
        updates?.cancel()
        updates = null
    }

    // Play has no purchases started from the store listing.
    override fun startPurchaseIntents() = Unit

    override fun stopPurchaseIntents() = Unit

    // endregion

    // region Attributes

    override fun setAttributes(attributes: ReadableMap, promise: Promise) = respond(promise) {
        RevFox.attributes.set(attributes.toHashMap().mapValues { it.value as String? })
        null
    }

    override fun setAttribute(field: String, value: String?, promise: Promise) = respond(promise) {
        setAttribute(field, value)
        null
    }

    private fun setAttribute(field: String, value: String?) {
        val attributes = RevFox.attributes
        when (field) {
            "email" -> attributes.setEmail(value)
            "displayName" -> attributes.setDisplayName(value)
            "phoneNumber" -> attributes.setPhoneNumber(value)
            "pushToken" -> attributes.setPushToken(value)
            "advertisingIdentifier" -> attributes.setAdvertisingId(value)
            // App Tracking Transparency has no Android counterpart.
            "trackingAuthorizationStatus" -> Unit
            "mediaSource" -> attributes.setMediaSource(value)
            "campaign" -> attributes.setCampaign(value)
            "adGroup" -> attributes.setAdGroup(value)
            "ad" -> attributes.setAd(value)
            "keyword" -> attributes.setKeyword(value)
            "creative" -> attributes.setCreative(value)
            "adjustID" -> attributes.setAdjustId(value)
            "appsflyerID" -> attributes.setAppsflyerId(value)
            "appstackID" -> attributes.setAppstackId(value)
            "fbAnonymousID" -> attributes.setFbAnonymousId(value)
            "firebaseAppInstanceID" -> attributes.setFirebaseAppInstanceId(value)
            "kochavaDeviceID" -> attributes.setKochavaDeviceId(value)
            "singularDeviceID" -> attributes.setSingularDeviceId(value)
            "tenjinAnalyticsInstallationID" -> attributes.setTenjinAnalyticsInstallationId(value)
            "airshipChannelID" -> attributes.setAirshipChannelId(value)
            "amplitudeDeviceID" -> attributes.setAmplitudeDeviceId(value)
            "amplitudeUserID" -> attributes.setAmplitudeUserId(value)
            "mixpanelDistinctID" -> attributes.setMixpanelDistinctId(value)
            "mparticleID" -> attributes.setMparticleId(value)
            "onesignalID" -> attributes.setOnesignalId(value)
            "onesignalUserID" -> attributes.setOnesignalUserId(value)
            "cleverTapID" -> attributes.setCleverTapId(value)
            "postHogUserID" -> attributes.setPostHogUserId(value)
            "customerioID" -> attributes.setCustomerioId(value)
            "iterableUserID" -> attributes.setIterableUserId(value)
            "iterableCampaignID" -> attributes.setIterableCampaignId(value)
            "iterableTemplateID" -> attributes.setIterableTemplateId(value)
            "brazeAliasName" -> attributes.setBrazeAliasName(value)
            "brazeAliasLabel" -> attributes.setBrazeAliasLabel(value)
            else -> throw ModuleException("invalid_attribute", "Unknown attribute \"$field\".")
        }
    }

    override fun collectDeviceIdentifiers(promise: Promise) = respond(promise) {
        RevFox.attributes.collectDeviceIdentifiers()
        null
    }

    override fun setAutomaticDeviceIdentifierCollectionEnabled(enabled: Boolean, promise: Promise) =
        respond(promise) {
            RevFox.attributes.automaticDeviceIdentifierCollectionEnabled = enabled
            null
        }

    // Apple Search Ads attribution has no Android counterpart.
    override fun enableAdServicesAttributionTokenCollection(promise: Promise) = respond(promise) { null }

    // endregion

    // region Products

    override fun fetchProducts(ids: ReadableArray, promise: Promise) = respond(promise) {
        val list = (0 until ids.size()).map { ids.getString(it)!! }
        RevFox.fetchProducts(list).remembered().inRequestedOrder(list).map { it.encode() }
    }

    override fun fetchPackage(id: String, promise: Promise) = respond(promise) {
        val pkg = RevFox.fetchPackage(id)
        pkg.encode(pkg.products.remembered())
    }

    override fun fetchPackages(promise: Promise) = respond(promise) {
        val packages = RevFox.fetchPackages()
        mapOf(
            "current" to packages.current?.id,
            "all" to packages.all.values.map { it.encode(it.products.remembered()) },
        )
    }

    // endregion

    // region Purchases

    override fun purchase(args: ReadableMap, promise: Promise) = respond(promise) { purchase(args.toHashMap()) }

    private suspend fun purchase(args: Map<String, Any?>): Map<String, Any?> {
        val activity = requireActivity("Google Play shows its purchase sheet over an activity.")
        // JavaScript says which package the product was shown in: the cache
        // keeps one product per id, however it was last fetched.
        val packageId = args["packageId"] as String?
        val offerId = args["offerId"] as String?
        val obfuscatedAccountId = args["obfuscatedAccountId"] as String?
        val isPersonalizedPrice = args["isPersonalizedPrice"] as Boolean? ?: false
        val result: RevFoxPurchaseResult = when (val product = product(args["productId"] as String)) {
            is ChannelProduct.OneTime -> {
                if (offerId != null) throw offerNotFound(product.id, offerId)
                RevFox.purchase(
                    activity,
                    product.product.copy(packageId = packageId),
                    obfuscatedAccountId,
                    isPersonalizedPrice,
                )
            }
            is ChannelProduct.BasePlan -> {
                val basePlan = product.basePlan.copy(packageId = packageId)
                val offer = offerId?.let { id ->
                    basePlan.offers.firstOrNull { it.id == id } ?: throw offerNotFound(product.id, id)
                }
                RevFox.purchase(
                    activity,
                    basePlan,
                    offer,
                    obfuscatedAccountId,
                    isPersonalizedPrice,
                    replacing = (args["replacing"] as Map<*, *>?)?.let { replacement ->
                        RevFoxSubscriptionReplacement(
                            oldProductId = replacement["oldProductId"] as String,
                            mode = RevFoxReplacementMode.valueOf(replacement["mode"] as String),
                        )
                    },
                )
            }
        }
        return result.encode()
    }

    // Play lists win-back offers with the base plan's other offers.
    override fun eligibleWinBackOffers(productId: String, promise: Promise) = respond(promise) { emptyList<Any>() }

    override fun isEligibleForIntroOffer(productId: String, promise: Promise) = respond(promise) {
        when (val product = product(productId)) {
            is ChannelProduct.BasePlan -> RevFox.isEligibleForIntroOffer(product.basePlan)
            is ChannelProduct.OneTime -> false
        }
    }

    override fun submitAppStoreTransaction(transactionId: String, promise: Promise) = promise.reject(
        "unsupported_platform",
        "submitAppStoreTransaction is iOS only. Use submitPlayStorePurchase on Android.",
    )

    override fun submitPlayStorePurchase(originalJson: String, signature: String, promise: Promise) =
        respond(promise) {
            val purchase = try {
                Purchase(originalJson, signature)
            } catch (e: JSONException) {
                throw ModuleException("invalid_purchase", "originalJson is not a Play purchase: ${e.message}")
            }
            RevFox.syncPurchase(purchase).encode()
        }

    override fun restorePurchases(promise: Promise) = respond(promise) { RevFox.restorePurchases().encode() }

    // endregion

    // region Store UI

    override fun showStoreMessages(types: ReadableArray?, promise: Promise) = respond(promise) {
        RevFox.showInAppMessages(requireActivity("Google Play shows its messages over an activity."))
        null
    }

    override fun showManageSubscriptions(subscriptionGroupId: String?, promise: Promise) = respond(promise) {
        showManageSubscriptions(subscriptionGroupId)
        null
    }

    private fun showManageSubscriptions(productId: String?) {
        val url = Uri.parse("https://play.google.com/store/account/subscriptions").buildUpon()
            .apply {
                if (productId != null) {
                    appendQueryParameter("sku", productId)
                    appendQueryParameter("package", reactContext.packageName)
                }
            }
            .build()
        val intent = Intent(Intent.ACTION_VIEW, url)
        val activity = reactContext.currentActivity
        try {
            if (activity != null) {
                activity.startActivity(intent)
            } else {
                reactContext.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        } catch (e: ActivityNotFoundException) {
            throw ModuleException("store_problem", "Nothing on this device can open Google Play's subscriptions page.")
        }
    }

    override fun presentOfferCodeRedeemSheet(promise: Promise) = iosOnly("presentOfferCodeRedeemSheet", promise)

    override fun beginRefundRequest(purchaseId: String, promise: Promise) = iosOnly("beginRefundRequest", promise)

    override fun appTransaction(promise: Promise) = iosOnly("appTransaction", promise)

    private fun iosOnly(method: String, promise: Promise) =
        promise.reject("unsupported_platform", "$method is iOS only.")

    // endregion

    // region Helpers

    private fun requireActivity(why: String): Activity =
        reactContext.currentActivity ?: throw ModuleException("no_activity", "No foreground activity. $why")

    private fun offerNotFound(productId: String, offerId: String) = ModuleException(
        "offer_not_found",
        "\"$productId\" has no offer \"$offerId\" this customer is eligible for.",
        mapOf("productId" to productId, "offerId" to offerId),
    )

    private suspend fun product(id: String): ChannelProduct =
        products[id]
            ?: RevFox.fetchProducts(listOf(id)).remembered().firstOrNull { it.id == id }
            ?: throw ModuleException(
                "product_not_found",
                "Google Play does not know a product \"$id\".",
                mapOf("productId" to id),
            )

    private fun List<RevFoxProduct>.remembered(): List<ChannelProduct> =
        flatMap { it.flatten() }.onEach { products[it.id] = it }

    /** The SDK groups base plans under their subscription; JavaScript gets them in the order it asked for. */
    private fun List<ChannelProduct>.inRequestedOrder(ids: List<String>): List<ChannelProduct> =
        sortedBy { product -> ids.indexOfFirst { it == product.id || it == product.id.substringBefore(':') } }

    /**
     * Answers [promise] with what [block] returns, converted for JavaScript, or
     * with the [RevFoxException] it throws, whose details JavaScript gets as
     * `userInfo`.
     */
    private fun respond(promise: Promise, block: suspend () -> Any?) {
        scope.launch {
            val value = try {
                block()
            } catch (e: RevFoxException) {
                promise.reject(e.channelCode, e.message, Arguments.makeNativeMap(e.channelDetails()))
                return@launch
            } catch (e: ModuleException) {
                promise.reject(e.code, e.message, Arguments.makeNativeMap(e.details))
                return@launch
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                promise.reject("unknown", e.message ?: e.toString(), e)
                return@launch
            }
            promise.resolve(toJs(value))
        }
    }

    @Suppress("UNCHECKED_CAST")
    private fun toJs(value: Any?): Any? = when (value) {
        // A block that ends in a call returning nothing yields Unit: JavaScript gets null.
        null, Unit -> null
        is Map<*, *> -> Arguments.makeNativeMap(value as Map<String, Any?>)
        is List<*> -> Arguments.makeNativeArray(value)
        else -> value
    }

    // endregion
}

/** A failure the module itself reports, under the same string codes as the SDK's. */
private class ModuleException(
    val code: String,
    message: String,
    val details: Map<String, String> = emptyMap(),
) : Exception(message)
