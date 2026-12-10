# Migrating to t1c-sdk-js 4.0.0

SDK 4.0.0 is released together with Trust1Connector (API and desktop) 4.0.0.

**Short version: no code changes are needed.** Every existing method keeps its name, parameters
and return type. The default `t1cApiUrl` stays `https://t1c.t1t.io` with the `https://localhost`
fallback, exactly as in 3.8.x. Everything new is **optional** and additive.

The SDK 4.0.0 also works with a 3.8.x connector; the new BOSA helpers then reject with
code `112999` ("Functionality not found") without calling the connector.

## 1. What changed in the SDK

| Change | Breaking? | Notes |
|---|---|---|
| Optional BOSA helpers on `client.beid(readerId)`: `signingStatus()`, `prepareSigning()`, `signBulk()`, `bosaStatus()` | No | Only for Belgian eID 1.8 with BOSA esign. See section 3. |
| `T1CLibException` gains optional `error` and `origin` | No | Only set for BOSA errors (codes `820001`-`820016`). Other errors keep exactly the same fields. |
| `TokenCertificate.certificates` (array) is now filled by the single-certificate calls (`rootCertificate()`, `intermediateCertificates()`, ...) | No | `certificate` is still the first certificate. The array lists every certificate the connector returned, e.g. the BOSA esign CA / root after the card's own CA. |
| `TokenSignResponseData.signatureSource` | No | Belgian eID on connector 4.0.0+: `'bosa'` (signed through esign) or `'card'`. Absent with 3.x connectors. |
| `client.beid()` return type is `AbstractEidBE & AbstractEidBeBosa` | No | Still assignable to `AbstractEidBE`. Only code that *implements* the SDK factory interface `AbstractFactory.createEidBE` itself must return the new helpers too. |
| `BosaErrorCodes`, `isBosaError()` exported | No | Helpers to recognise BOSA errors. |

## 2. What changes in the connector (behaviour, not API)

These come from Trust1Connector 4.0.0 itself, so they apply to every SDK version. They only
affect a **Belgian eID 1.8** on a computer where the BOSA esign path is active (BOSA enabled in the
connector profile, esign installed, Windows 10/11 or macOS 14.6+). eID 1.7 cards, other
platforms and all other card types behave as in 3.8.x.

| Call | 3.8.x | 4.0.0 with BOSA active |
|---|---|---|
| `sign()` / `signRaw()` | Signs on the card, PIN from the request or the OS dialog | Signs through esign. esign shows its own PIN / MyGov.be and consent dialogs; `pin` and `osDialog` in the request are ignored. The signature format is the same (raw r\|\|s). Can take minutes; there is no SDK timeout. |
| `nonRepudiationCertificate()` | On-card certificate | The remote esign certificate (issuer "eSign CA eID"). When there is none yet, esign is opened to retrieve it first and the call waits. |
| `intermediateCertificates()` / `rootCertificate()` | Card CA / root | Same first certificate; the esign CA / root is added after it (see `certificates`). |
| `allAlgoRefs()` | Card algorithms | `sha2_256`, `sha2_384`, `sha2_512` |
| `sign(body, bulk=true)` | One PIN entry for many signatures | Works, but each hash is a separate esign request. Use `signBulk()` for one consent per 50 hashes. |
| `readers()` | | The BOSA virtual reader ("BeIDX ...") is hidden. Do not sign with it: requests on it fail with `820016`. |
| Errors | | New error codes `820001`-`820016` (see section 4). |

**What you should check:** if your application shows its own PIN pad for eID signing, hide it when
`signingStatus().data.source` is not `'card'` (on the BOSA path the PIN is entered in esign, also during onboarding). Nothing else is required.

## 3. Optional BOSA helpers

All four need Trust1Connector 4.0.0+. None of them sends a PIN.

```javascript
const beid = client.beid(readerId);

// How will a signature be made right now?
const status = await beid.signingStatus();
// status.data.source: 'card' | 'bosa' | 'none'
// status.data.action: 'retrieve' | 'confirm' | 'install' | 'start' | 'update' (only when something is needed)

// Let the user get the remote signing certificate up front (opens esign when needed, waits up to timeout seconds)
if (status.data.source === 'none' && status.data.action === 'retrieve') {
  await beid.prepareSigning({timeout: 600});
}

// Many hashes, one esign consent per 50 hashes
const res = await beid.signBulk({
  hashes: [{data: hash1Base64, docName: 'contract.pdf'}, {data: hash2Base64, docName: 'annex.pdf'}],
  algorithm: 'sha2_256',
});
// res.data.signatures: base64 signatures in the same order; res.data.requests: number of consents

// Support / diagnostics information
const health = await beid.bosaStatus({refresh: true});
```

| Method | Connector endpoint |
|---|---|
| `signingStatus()` | `GET /v3/modules/beid/apps/token/readers/{readerId}/signing-status` |
| `prepareSigning({timeout})` | `POST /v3/modules/beid/apps/token/readers/{readerId}/prepare-signing?timeout=` |
| `signBulk(body)` | `POST /v3/modules/beid/apps/token/readers/{readerId}/sign-bulk` |
| `bosaStatus({refresh})` | `GET /v3/modules/bosa/status?readerId=&refresh=` |

`prepareSigning()` and `signBulk()` reject with `820001` (BOSA_NOT_AVAILABLE) for an eID 1.7 or when
the BOSA path is not active: keep using `sign()` there.

## 4. BOSA error codes

BOSA errors carry `code`, `description`, plus `error` (stable name) and `origin`
(`connector`, `bosa`, `bosa_backend`, `card`, `user`).

| Code | `error` | Meaning |
|---|---|---|
| 820001 | BOSA_NOT_AVAILABLE | esign not installed, OS not supported, or not an eID 1.8 on the BOSA path |
| 820002 | BOSA_NOT_RUNNING | esign is not running in this user session |
| 820003 | BOSA_OUTDATED | esign must be updated |
| 820004 | BOSA_BUSY | esign is busy with another request |
| 820005 | BOSA_CERT_REQUIRED | No valid remote signing certificate: call `prepareSigning()` |
| 820006 | BOSA_CANCELLED | The user cancelled |
| 820007 | BOSA_BACKEND_ERROR | esign.belgium.be error (connectivity, server, credentials) |
| 820008 | BOSA_NOT_ALLOWED | esign.belgium.be refused the signature |
| 820009 | BOSA_NO_SLOTS | No free BOSA virtual card slot |
| 820010 | BOSA_CERT_AMBIGUOUS | Several certificates may belong to this card; the user must confirm one |
| 820011 | BOSA_TIMEOUT | esign did not answer in time |
| 820012 | BOSA_CARD_ERROR | esign could not use the card |
| 820013 | BOSA_BULK_LIMIT | Too many hashes for one bulk request |
| 820014 | BOSA_ERROR | Other esign error |
| 820015 | BOSA_MULTI_SESSION_DENIED | BOSA disabled on this multi-session server |
| 820016 | BOSA_VIRTUAL_READER | The request used the BOSA virtual reader instead of the physical card |

```javascript
import {isBosaError} from 't1c-sdk-js';

try {
  await client.beid(readerId).sign(data);
} catch (e) {
  if (isBosaError(e) && e.error === 'BOSA_CERT_REQUIRED') {
    await client.beid(readerId).prepareSigning();   // then retry the signature
  } else {
    throw e;
  }
}
```
