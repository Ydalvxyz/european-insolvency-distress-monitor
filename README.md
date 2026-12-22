# European Corporate Insolvency & Distress Monitor

**Built by OrbitGuard Labs**

Real-time, structured cross-border European corporate insolvency, bankruptcy, liquidation, and distress feed aggregated directly from **official government registry APIs**:

- **United Kingdom — The Gazette (Insolvency)** (`uk-gazette-insolvency`): Winding-up resolutions, liquidator appointments, petitions, and administration notices with Companies House numbers.
- **France — BODACC Procédures Collectives** (`france-bodacc-insolvency`): Official French commercial court filings for judicial liquidations (*liquidation judiciaire*), receiverships (*redressement judiciaire*), and safeguard proceedings (*sauvegarde*).
- **Switzerland — SHAB / SOGC Bankruptcies** (`switzerland-shab-bankruptcy`): Swiss Official Gazette of Commerce bankruptcy publications, calls to creditors, asset-lack suspensions, and schedules of claims across all cantons.

## Ideal B2B Use Cases

- **Credit Risk & KYB Monitoring**: Automated daily alerts when counterparties, suppliers, or borrowers enter insolvency across UK, France, and Switzerland.
- **Trade Credit Insurance & Factoring**: Early distress signals before balance-sheet deterioration hits annual filings.
- **Distressed M&A & Restructuring Advisory**: Identify liquidations, receiverships, and bankruptcy auctions directly from official court gazettes.
- **AI Agents & MCP Workflows**: Deterministic `recordId` and SHA-256 `contentHash` fields enable clean delta detection and automated webhooks.

## Pricing (Pay-Per-Event)

| Event | Price | Description |
| --- | --- | --- |
| `run-start` | `$0.01` | Charged once per Actor run |
| `insolvency-notice-extracted` | `$0.005` | Charged per normalized insolvency notice pushed to the dataset |

## Sample Output

```json
{
  "recordId": "uk-gazette-insolvency-a1b2c3d4e5f60718",
  "source": "uk-gazette-insolvency",
  "sourceName": "UK The Gazette (Insolvency)",
  "countryCode": "GB",
  "jurisdiction": "United Kingdom",
  "entityName": "EXAMPLE MANUFACTURING LTD",
  "registrationNumber": "06849443",
  "noticeType": "Resolutions for Winding Up",
  "noticeCode": "2441",
  "referenceId": "5279379",
  "courtOrOffice": "The London/Edinburgh/Belfast Gazette",
  "location": "United Kingdom",
  "publishedAt": "2026-12-22T14:20:16.000Z",
  "language": "en",
  "summary": "EXAMPLE MANUFACTURING LTD (Company Number: 06849443) ...",
  "url": "https://www.thegazette.co.uk/notice/5279379",
  "contentHash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "scrapedAt": "2026-12-22T20:00:00.000Z",
  "metadata": {
    "noticeStatus": "published",
    "updatedAt": "2026-12-22T14:20:17.000Z"
  }
}
```

## Zero-Config Default Run

Simply click **Start** with default settings to fetch the latest **60 official insolvency notices** (20 UK Gazette + 20 France BODACC + 20 Switzerland SHAB) plus a `RUN_SUMMARY` report in the Key-Value Store.
