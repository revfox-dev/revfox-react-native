package com.revfox.reactnative

import com.revfox.RevFoxBasePlan
import com.revfox.RevFoxCustomer
import com.revfox.RevFoxErrorCode
import com.revfox.RevFoxException
import com.revfox.RevFoxOffer
import com.revfox.RevFoxPricingPhase
import com.revfox.RevFoxOwnedPurchase
import com.revfox.RevFoxPackage
import com.revfox.RevFoxPeriod
import com.revfox.RevFoxPrice
import com.revfox.RevFoxProduct
import com.revfox.RevFoxPurchase
import com.revfox.RevFoxPurchaseResult
import com.revfox.RevFoxRecurrence
import java.util.Currency
import java.util.Locale

// What crosses to JavaScript: maps of plain values, in the same wire form as
// the Flutter plugin. Enums travel by name, dates as epoch milliseconds,
// decimals as plain strings so no precision is lost on the way.

/**
 * A product as JavaScript sees it: a one-time product, or a single base plan
 * of a subscription under the id `productId:basePlanId`.
 */
internal sealed interface ChannelProduct {
    val id: String

    data class OneTime(val product: RevFoxProduct.OneTime) : ChannelProduct {
        override val id: String get() = product.id
    }

    data class BasePlan(val subscription: RevFoxProduct.Subscription, val basePlan: RevFoxBasePlan) : ChannelProduct {
        override val id: String get() = basePlan.storeId
    }
}

internal fun RevFoxProduct.flatten(): List<ChannelProduct> = when (this) {
    is RevFoxProduct.OneTime -> listOf(ChannelProduct.OneTime(this))
    is RevFoxProduct.Subscription -> basePlans.map { ChannelProduct.BasePlan(this, it) }
}

internal fun RevFoxCustomer.encode(): Map<String, Any?> = mapOf(
    "id" to id,
    "isAnonymous" to isAnonymous,
    "benefits" to benefits,
    "purchases" to purchases.map { it.encode() },
)

private fun RevFoxOwnedPurchase.encode(): Map<String, Any?> = mapOf(
    "id" to id,
    "productId" to productId,
    "store" to store,
    "environment" to environment.name,
    "benefits" to benefits,
    "isActive" to isActive,
    "willRenew" to willRenew,
    "inGracePeriod" to inGracePeriod,
    // Play has no family sharing.
    "ownership" to "PURCHASED",
    "purchasedAt" to purchasedAtMillis,
    "renewedAt" to renewedAtMillis,
    "expiresAt" to expiresAtMillis,
    "unsubscribedAt" to unsubscribedAtMillis,
    "billingIssueDetectedAt" to billingIssueDetectedAtMillis,
    "gracePeriodExpiresAt" to gracePeriodExpiresAtMillis,
    "periodType" to periodType.name,
    "managementUrl" to managementUrl,
    "pendingProductId" to pendingProductId,
)

private fun RevFoxPeriod.encode(): Map<String, Any?> = mapOf(
    "unit" to unit.name,
    "value" to count,
)

private fun RevFoxPricingPhase.encode(): Map<String, Any?> = mapOf(
    "paymentMode" to when {
        price.amount.signum() == 0 -> "FREE_TRIAL"
        recurrence == RevFoxRecurrence.NONE -> "PAY_UP_FRONT"
        else -> "PAY_AS_YOU_GO"
    },
    "price" to price.amount.toPlainString(),
    "displayPrice" to price.formatted,
    "period" to billingPeriod.encode(),
    "periodCount" to maxOf(1, cycleCount),
)

/** JavaScript's phases stop before the base price, which an offer's last phase is. */
private fun RevFoxOffer.encode(kind: String): Map<String, Any?>? {
    val discounted = phases.dropLast(1).map { it.encode() }
    val first = discounted.firstOrNull() ?: return null
    return first + mapOf(
        "id" to id,
        "kind" to kind,
        "tags" to tags,
        "phases" to discounted,
    )
}

internal fun ChannelProduct.encode(): Map<String, Any?> = when (this) {
    is ChannelProduct.OneTime -> productMap(
        id = id,
        kind = if (product.isConsumable) "CONSUMABLE" else "NON_CONSUMABLE",
        title = product.title,
        description = product.description,
        price = product.price,
        subscriptionPeriod = null,
        subscriptionGroupId = null,
        introductoryOffer = null,
        promotionalOffers = emptyList(),
        packageId = product.packageId,
    )
    is ChannelProduct.BasePlan -> productMap(
        id = id,
        kind = if (basePlan.isPrepaid) "NON_RENEWABLE_SUBSCRIPTION" else "AUTO_RENEWABLE_SUBSCRIPTION",
        title = subscription.title,
        description = subscription.description,
        price = basePlan.price,
        subscriptionPeriod = basePlan.billingPeriod.encode(),
        subscriptionGroupId = basePlan.productId,
        introductoryOffer = basePlan.defaultOffer?.encode("INTRODUCTORY"),
        promotionalOffers = (basePlan.offers - setOfNotNull(basePlan.defaultOffer)).mapNotNull { it.encode("PROMOTIONAL") },
        packageId = basePlan.packageId,
    )
}

private fun productMap(
    id: String,
    kind: String,
    title: String,
    description: String,
    price: RevFoxPrice,
    subscriptionPeriod: Map<String, Any?>?,
    subscriptionGroupId: String?,
    introductoryOffer: Map<String, Any?>?,
    promotionalOffers: List<Map<String, Any?>>,
    packageId: String?,
): Map<String, Any?> = mapOf(
    "id" to id,
    "kind" to kind,
    "title" to title,
    "description" to description,
    "price" to price.amount.toPlainString(),
    "displayPrice" to price.formatted,
    "currencyCode" to price.currencyCode,
    "currencySymbol" to currencySymbol(price.currencyCode),
    "subscriptionPeriod" to subscriptionPeriod,
    "subscriptionGroupId" to subscriptionGroupId,
    "isFamilyShareable" to false,
    "introductoryOffer" to introductoryOffer,
    "promotionalOffers" to promotionalOffers,
    "winBackOffers" to emptyList<Any>(),
    "packageId" to packageId,
)

private fun currencySymbol(code: String): String? =
    runCatching { Currency.getInstance(code).getSymbol(Locale.getDefault()) }.getOrNull()

internal fun RevFoxPackage.encode(products: List<ChannelProduct>): Map<String, Any?> = mapOf(
    "id" to id,
    "displayName" to displayName,
    "products" to products.map { it.encode() },
    "metadata" to metadata,
    "packageProducts" to packageProducts.map {
        mapOf(
            "identifier" to it.identifier,
            "type" to it.type.name,
            "displayName" to it.displayName,
            "storeIds" to it.storeIds,
        )
    },
)

private fun RevFoxPurchase.encode(): Map<String, Any?> = mapOf(
    "id" to id,
    "originalTransactionId" to originalPurchaseId,
    "customerId" to customerId,
    "ownerId" to ownerId,
    "accountId" to accountId,
    "environment" to environment,
    "store" to store,
    "productId" to productId,
    "productDisplayName" to productDisplayName,
    "country" to country,
    "purchasedAt" to purchasedAtMillis,
    "expiresAt" to expiresAtMillis,
    "price" to price?.toDouble(),
    "priceInPurchasedCurrency" to priceInPurchasedCurrency?.toDouble(),
    "amountPaid" to amountPaid?.toDouble(),
    "currency" to currency,
    "type" to type,
    "renewalNumber" to renewalNumber,
    "commissionPercentage" to commissionPercentage?.toDouble(),
    "taxPercentage" to taxPercentage?.toDouble(),
    "benefits" to benefits,
    "purchaseToken" to purchaseToken,
)

internal fun RevFoxPurchaseResult.encode(): Map<String, Any?> = when (this) {
    is RevFoxPurchaseResult.Success -> mapOf(
        "status" to "success",
        "transaction" to purchase.encode(),
        "customer" to customer.encode(),
    )
    RevFoxPurchaseResult.UserCancelled -> mapOf("status" to "userCancelled")
    RevFoxPurchaseResult.Pending -> mapOf("status" to "pending")
}

/** The string codes JavaScript branches on, as the SDK reported them before its codes were typed. */
internal val RevFoxException.channelCode: String
    get() = when (code) {
        RevFoxErrorCode.HTTP_ERROR -> "http_$httpStatus"
        RevFoxErrorCode.BACKEND_ERROR -> backendCode ?: code.wireName
        else -> code.wireName
    }

/** The `userInfo` map the SDK attached before its errors were typed. */
internal fun RevFoxException.channelDetails(): Map<String, String> = buildMap {
    putAll(backendDetails)
    httpStatus?.let { put("httpStatus", it.toString()) }
    playResponseCode?.let { put("responseCode", it.toString()) }
    playDebugMessage?.let { put("debugMessage", it) }
    productId?.let { put("productId", it) }
    (offerId ?: "".takeIf { code == RevFoxErrorCode.OFFER_NOT_FOUND })?.let { put("offerId", it) }
    (orderId ?: "".takeIf { code == RevFoxErrorCode.PURCHASE_PENDING })?.let { put("orderId", it) }
    cause?.let { put("underlyingError", it.toString()) }
}
