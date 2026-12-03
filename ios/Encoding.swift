import Foundation
import RevFox

// What crosses to JavaScript: dictionaries of plain values, in the same wire
// form as the Flutter plugin.
// Enums travel by raw value, dates as epoch milliseconds, decimals as strings
// so no precision is lost on the way.

/// Drops Swift optionals into the `NSNull` React Native turns into `null`.
private func object(_ fields: [String: Any?]) -> [String: Any] {
    fields.mapValues { $0 ?? NSNull() }
}

private func millis(_ date: Date?) -> Int64? {
    date.map { Int64(($0.timeIntervalSince1970 * 1000).rounded()) }
}

private func decimal(_ value: Decimal) -> String {
    NSDecimalNumber(decimal: value).stringValue
}

extension RevFoxCustomer {
    var encoded: [String: Any] {
        object([
            "id": id,
            "isAnonymous": isAnonymous,
            "benefits": benefits,
            "purchases": purchases.map(\.encoded),
        ])
    }
}

extension RevFoxPurchaseStatus {
    var encoded: [String: Any] {
        object([
            "id": id,
            "productId": productId,
            "store": store,
            "environment": environment.rawValue,
            "benefits": benefits,
            "isActive": isActive,
            "willRenew": willRenew,
            "inGracePeriod": inGracePeriod,
            "ownership": ownership.rawValue,
            "purchasedAt": millis(purchasedAt),
            "renewedAt": millis(renewedAt),
            "expiresAt": millis(expiresAt),
            "unsubscribedAt": millis(unsubscribedAt),
            "billingIssueDetectedAt": millis(billingIssueDetectedAt),
            "gracePeriodExpiresAt": millis(gracePeriodExpiresAt),
            "periodType": periodType.rawValue,
            "managementUrl": managementURL?.absoluteString,
            "pendingProductId": pendingProductId,
        ])
    }
}

extension RevFoxSubscriptionPeriod {
    var encoded: [String: Any] {
        ["unit": unit.rawValue, "value": value]
    }
}

extension RevFoxOffer {
    var encoded: [String: Any] {
        object([
            "id": id,
            "kind": kind.rawValue,
            "paymentMode": paymentMode.rawValue,
            "price": decimal(price),
            "displayPrice": displayPrice,
            "period": period.encoded,
            "periodCount": periodCount,
            "tags": [String](),
            "phases": [phase],
        ])
    }

    private var phase: [String: Any] {
        [
            "paymentMode": paymentMode.rawValue,
            "price": decimal(price),
            "displayPrice": displayPrice,
            "period": period.encoded,
            "periodCount": periodCount,
        ]
    }
}

extension RevFoxProduct {
    var encoded: [String: Any] {
        object([
            "id": id,
            "kind": kind.rawValue,
            "title": title,
            "description": description,
            "price": decimal(price),
            "displayPrice": displayPrice,
            "currencyCode": currencyCode,
            "currencySymbol": currencySymbol,
            "subscriptionPeriod": subscriptionPeriod?.encoded,
            "subscriptionGroupId": subscriptionGroupId,
            "isFamilyShareable": isFamilyShareable,
            "introductoryOffer": introductoryOffer?.encoded,
            "promotionalOffers": promotionalOffers.map(\.encoded),
            "winBackOffers": winBackOffers.map(\.encoded),
            "packageId": packageId,
        ])
    }
}

extension RevFoxPackage {
    var encoded: [String: Any] {
        object([
            "id": id,
            "displayName": displayName,
            "products": products.map(\.encoded),
            "metadata": metadata,
            "packageProducts": packageProducts.map { product in
                object([
                    "identifier": product.identifier,
                    "type": product.type.rawValue,
                    "displayName": product.displayName,
                    "storeIds": product.storeIds,
                ])
            },
        ])
    }
}

extension RevFoxTransaction {
    var encoded: [String: Any] {
        object([
            "id": id,
            "originalTransactionId": originalTransactionId,
            "customerId": customerId,
            "ownerId": ownerId,
            "accountId": accountId,
            "environment": environment,
            "store": store,
            "productId": productId,
            "productDisplayName": productDisplayName,
            "country": country,
            "purchasedAt": millis(purchasedAt),
            "expiresAt": millis(expiresAt),
            "price": price,
            "priceInPurchasedCurrency": priceInPurchasedCurrency,
            "amountPaid": amountPaid,
            "currency": currency,
            "type": type,
            "renewalNumber": renewalNumber,
            "commissionPercentage": commissionPercentage,
            "taxPercentage": taxPercentage,
            "benefits": benefits,
            "jws": jws,
        ])
    }
}

extension RevFoxPurchaseIntent {
    var encoded: [String: Any] {
        object([
            "product": product.encoded,
            "offer": offer?.encoded,
        ])
    }
}

extension RevFoxAppTransaction {
    var encoded: [String: Any] {
        object([
            "originalAppVersion": originalAppVersion,
            "originalPurchaseDate": millis(originalPurchaseDate),
            "appVersion": appVersion,
            "environment": environment.rawValue,
        ])
    }
}

extension RevFoxPurchaseResult {
    var encoded: [String: Any] {
        switch self {
        case let .success(transaction, customer):
            return [
                "status": "success",
                "transaction": transaction.encoded,
                "customer": customer.encoded,
            ]
        case .userCancelled:
            return ["status": "userCancelled"]
        case .pending:
            return ["status": "pending"]
        }
    }
}
