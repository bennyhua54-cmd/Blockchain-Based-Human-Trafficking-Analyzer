(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-REPORT-HASH u101)
(define-constant ERR-INVALID-LOCATION u102)
(define-constant ERR-INVALID-REPORT-TYPE u103)
(define-constant ERR-INVALID-SEVERITY u104)
(define-constant ERR-INVALID-VOTING-THRESHOLD u105)
(define-constant ERR-REPORT-ALREADY-EXISTS u106)
(define-constant ERR-REPORT-NOT-FOUND u107)
(define-constant ERR-INVALID-TIMESTAMP u108)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u109)
(define-constant ERR-INVALID-MIN-EVIDENCE u110)
(define-constant ERR-INVALID-MAX-EVIDENCE u111)
(define-constant ERR-REPORT-UPDATE-NOT-ALLOWED u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-REPORTS-EXCEEDED u114)
(define-constant ERR-INVALID-REPORT-STATUS u115)
(define-constant ERR-INVALID-CONFIDENCE u116)
(define-constant ERR-INVALID-GRACE-PERIOD u117)
(define-constant ERR-INVALID-CURRENCY u118)
(define-constant ERR-INVALID-CATEGORY u119)
(define-constant ERR-INVALID-STATUS u120)

(define-data-var next-report-id uint u0)
(define-data-var max-reports uint u10000)
(define-data-var submission-fee uint u500)
(define-data-var authority-contract (optional principal) none)
(define-data-var registry-contract principal tx-sender)

(define-map reports
  uint
  {
    reporter: principal,
    hash: (buff 32),
    location: (string-ascii 100),
    report-type: (string-ascii 50),
    severity: uint,
    voting-threshold: uint,
    timestamp: uint,
    confidence: uint,
    grace-period: uint,
    currency: (string-ascii 20),
    status: bool,
    min-evidence: uint,
    max-evidence: uint,
    category: (string-ascii 50)
  }
)

(define-map reports-by-hash
  (buff 32)
  uint)

(define-map report-updates
  uint
  {
    update-location: (string-ascii 100),
    update-severity: uint,
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-report (id uint))
  (map-get? reports id)
)

(define-read-only (get-report-updates (id uint))
  (map-get? report-updates id)
)

(define-read-only (is-report-registered (hash (buff 32)))
  (is-some (map-get? reports-by-hash hash))
)

(define-private (validate-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-REPORT-HASH))
)

(define-private (validate-location (loc (string-ascii 100)))
  (if (and (> (len loc) u0) (<= (len loc) u100))
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-report-type (type (string-ascii 50)))
  (if (or (is-eq type "sighting") (is-eq type "tip") (is-eq type "evidence"))
      (ok true)
      (err ERR-INVALID-REPORT-TYPE))
)

(define-private (validate-severity (sev uint))
  (if (and (>= sev u1) (<= sev u10))
      (ok true)
      (err ERR-INVALID-SEVERITY))
)

(define-private (validate-voting-threshold (threshold uint))
  (if (and (> threshold u0) (<= threshold u100))
      (ok true)
      (err ERR-INVALID-VOTING-THRESHOLD))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-confidence (conf uint))
  (if (<= conf u100)
      (ok true)
      (err ERR-INVALID-CONFIDENCE))
)

(define-private (validate-grace-period (period uint))
  (if (<= period u30)
      (ok true)
      (err ERR-INVALID-GRACE-PERIOD))
)

(define-private (validate-currency (cur (string-ascii 20)))
  (if (or (is-eq cur "STX") (is-eq cur "USD") (is-eq cur "BTC"))
      (ok true)
      (err ERR-INVALID-CURRENCY))
)

(define-private (validate-min-evidence (min uint))
  (if (> min u0)
      (ok true)
      (err ERR-INVALID-MIN-EVIDENCE))
)

(define-private (validate-max-evidence (max uint))
  (if (> max u0)
      (ok true)
      (err ERR-INVALID-MAX-EVIDENCE))
)

(define-private (validate-category (cat (string-ascii 50)))
  (if (or (is-eq cat "human") (is-eq cat "labor") (is-eq cat "sex"))
      (ok true)
      (err ERR-INVALID-CATEGORY))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-reports (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-MAX-REPORTS-EXCEEDED))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-reports new-max)
    (ok true)
  )
)

(define-public (set-submission-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set submission-fee new-fee)
    (ok true)
  )
)

(define-public (set-registry-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set registry-contract contract-principal)
    (ok true)
  )
)

(define-public (submit-report
  (data-hash (buff 32))
  (location (string-ascii 100))
  (report-type (string-ascii 50))
  (severity uint)
  (voting-threshold uint)
  (confidence uint)
  (grace-period uint)
  (currency (string-ascii 20))
  (min-evidence uint)
  (max-evidence uint)
  (category (string-ascii 50))
)
  (let (
        (next-id (var-get next-report-id))
        (current-max (var-get max-reports))
        (authority (var-get authority-contract))
        (is-registered (unwrap-panic (contract-call? (var-get registry-contract) is-registered tx-sender)))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-REPORTS-EXCEEDED))
    (asserts! is-registered (err ERR-NOT-AUTHORIZED))
    (try! (validate-hash data-hash))
    (try! (validate-location location))
    (try! (validate-report-type report-type))
    (try! (validate-severity severity))
    (try! (validate-voting-threshold voting-threshold))
    (try! (validate-confidence confidence))
    (try! (validate-grace-period grace-period))
    (try! (validate-currency currency))
    (try! (validate-min-evidence min-evidence))
    (try! (validate-max-evidence max-evidence))
    (try! (validate-category category))
    (asserts! (is-none (map-get? reports-by-hash data-hash)) (err ERR-REPORT-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get submission-fee) tx-sender authority-recipient))
    )
    (map-set reports next-id
      {
        reporter: tx-sender,
        hash: data-hash,
        location: location,
        report-type: report-type,
        severity: severity,
        voting-threshold: voting-threshold,
        timestamp: block-height,
        confidence: confidence,
        grace-period: grace-period,
        currency: currency,
        status: true,
        min-evidence: min-evidence,
        max-evidence: max-evidence,
        category: category
      }
    )
    (map-set reports-by-hash data-hash next-id)
    (var-set next-report-id (+ next-id u1))
    (print { event: "report-submitted", id: next-id })
    (ok next-id)
  )
)

(define-public (update-report
  (report-id uint)
  (update-location (string-ascii 100))
  (update-severity uint)
)
  (let ((report (map-get? reports report-id)))
    (match report
      r
        (begin
          (asserts! (is-eq (get reporter r) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-location update-location))
          (try! (validate-severity update-severity))
          (map-set reports report-id
            {
              reporter: (get reporter r),
              hash: (get hash r),
              location: update-location,
              report-type: (get report-type r),
              severity: update-severity,
              voting-threshold: (get voting-threshold r),
              timestamp: block-height,
              confidence: (get confidence r),
              grace-period: (get grace-period r),
              currency: (get currency r),
              status: (get status r),
              min-evidence: (get min-evidence r),
              max-evidence: (get max-evidence r),
              category: (get category r)
            }
          )
          (map-set report-updates report-id
            {
              update-location: update-location,
              update-severity: update-severity,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "report-updated", id: report-id })
          (ok true)
        )
      (err ERR-REPORT-NOT-FOUND)
    )
  )
)

(define-public (get-report-count)
  (ok (var-get next-report-id))
)

(define-public (check-report-existence (hash (buff 32)))
  (ok (is-report-registered hash))
)