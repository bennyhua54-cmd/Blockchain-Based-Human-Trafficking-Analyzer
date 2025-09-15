import { describe, it, expect, beforeEach } from "vitest";
import { bufferCV, stringAsciiCV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_REPORT_HASH = 101;
const ERR_INVALID_LOCATION = 102;
const ERR_INVALID_REPORT_TYPE = 103;
const ERR_INVALID_SEVERITY = 104;
const ERR_INVALID_VOTING_THRESHOLD = 105;
const ERR_REPORT_ALREADY_EXISTS = 106;
const ERR_REPORT_NOT_FOUND = 107;
const ERR_AUTHORITY_NOT_VERIFIED = 109;
const ERR_INVALID_MIN_EVIDENCE = 110;
const ERR_INVALID_MAX_EVIDENCE = 111;
const ERR_MAX_REPORTS_EXCEEDED = 114;
const ERR_INVALID_UPDATE_PARAM = 113;
const ERR_INVALID_CONFIDENCE = 116;
const ERR_INVALID_GRACE_PERIOD = 117;
const ERR_INVALID_CURRENCY = 118;
const ERR_INVALID_CATEGORY = 119;

interface Report {
  reporter: string;
  hash: Uint8Array;
  location: string;
  reportType: string;
  severity: number;
  votingThreshold: number;
  timestamp: number;
  confidence: number;
  gracePeriod: number;
  currency: string;
  status: boolean;
  minEvidence: number;
  maxEvidence: number;
  category: string;
}

interface ReportUpdate {
  updateLocation: string;
  updateSeverity: number;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class ReportContractMock {
  state: {
    nextReportId: number;
    maxReports: number;
    submissionFee: number;
    authorityContract: string | null;
    registryContract: string;
    reports: Map<number, Report>;
    reportUpdates: Map<number, ReportUpdate>;
    reportsByHash: Map<string, number>;
  } = {
    nextReportId: 0,
    maxReports: 10000,
    submissionFee: 500,
    authorityContract: null,
    registryContract: "ST1TEST",
    reports: new Map(),
    reportUpdates: new Map(),
    reportsByHash: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  registeredPrincipals: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextReportId: 0,
      maxReports: 10000,
      submissionFee: 500,
      authorityContract: null,
      registryContract: "ST1TEST",
      reports: new Map(),
      reportUpdates: new Map(),
      reportsByHash: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.registeredPrincipals = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isRegistered(principal: string): Result<boolean> {
    return { ok: true, value: this.registeredPrincipals.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setSubmissionFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.submissionFee = newFee;
    return { ok: true, value: true };
  }

  submitReport(
    dataHash: Uint8Array,
    location: string,
    reportType: string,
    severity: number,
    votingThreshold: number,
    confidence: number,
    gracePeriod: number,
    currency: string,
    minEvidence: number,
    maxEvidence: number,
    category: string
  ): Result<number> {
    if (this.state.nextReportId >= this.state.maxReports) return { ok: false, value: ERR_MAX_REPORTS_EXCEEDED };
    if (dataHash.length !== 32) return { ok: false, value: ERR_INVALID_REPORT_HASH };
    if (!location || location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (!["sighting", "tip", "evidence"].includes(reportType)) return { ok: false, value: ERR_INVALID_REPORT_TYPE };
    if (severity < 1 || severity > 10) return { ok: false, value: ERR_INVALID_SEVERITY };
    if (votingThreshold <= 0 || votingThreshold > 100) return { ok: false, value: ERR_INVALID_VOTING_THRESHOLD };
    if (confidence > 100) return { ok: false, value: ERR_INVALID_CONFIDENCE };
    if (gracePeriod > 30) return { ok: false, value: ERR_INVALID_GRACE_PERIOD };
    if (!["STX", "USD", "BTC"].includes(currency)) return { ok: false, value: ERR_INVALID_CURRENCY };
    if (minEvidence <= 0) return { ok: false, value: ERR_INVALID_MIN_EVIDENCE };
    if (maxEvidence <= 0) return { ok: false, value: ERR_INVALID_MAX_EVIDENCE };
    if (!["human", "labor", "sex"].includes(category)) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (!this.isRegistered(this.caller).value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    const hashKey = dataHash.toString();
    if (this.state.reportsByHash.has(hashKey)) return { ok: false, value: ERR_REPORT_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    this.stxTransfers.push({ amount: this.state.submissionFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextReportId;
    const report: Report = {
      reporter: this.caller,
      hash: dataHash,
      location,
      reportType,
      severity,
      votingThreshold,
      timestamp: this.blockHeight,
      confidence,
      gracePeriod,
      currency,
      status: true,
      minEvidence,
      maxEvidence,
      category,
    };
    this.state.reports.set(id, report);
    this.state.reportsByHash.set(hashKey, id);
    this.state.nextReportId++;
    return { ok: true, value: id };
  }

  getReport(id: number): Report | null {
    return this.state.reports.get(id) || null;
  }

  updateReport(id: number, updateLocation: string, updateSeverity: number): Result<boolean> {
    const report = this.state.reports.get(id);
    if (!report) return { ok: false, value: false };
    if (report.reporter !== this.caller) return { ok: false, value: false };
    if (!updateLocation || updateLocation.length > 100) return { ok: false, value: false };
    if (updateSeverity < 1 || updateSeverity > 10) return { ok: false, value: false };

    const updated: Report = {
      ...report,
      location: updateLocation,
      severity: updateSeverity,
      timestamp: this.blockHeight,
    };
    this.state.reports.set(id, updated);
    this.state.reportUpdates.set(id, {
      updateLocation,
      updateSeverity,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getReportCount(): Result<number> {
    return { ok: true, value: this.state.nextReportId };
  }

  checkReportExistence(dataHash: Uint8Array): Result<boolean> {
    return { ok: true, value: this.state.reportsByHash.has(dataHash.toString()) };
  }
}

describe("ReportContract", () => {
  let contract: ReportContractMock;

  beforeEach(() => {
    contract = new ReportContractMock();
    contract.reset();
  });

  it("submits a report successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    const result = contract.submitReport(
      dataHash,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const report = contract.getReport(0);
    expect(report?.location).toBe("LocationX");
    expect(report?.reportType).toBe("sighting");
    expect(report?.severity).toBe(5);
    expect(report?.votingThreshold).toBe(50);
    expect(report?.confidence).toBe(80);
    expect(report?.gracePeriod).toBe(7);
    expect(report?.currency).toBe("STX");
    expect(report?.minEvidence).toBe(1);
    expect(report?.maxEvidence).toBe(10);
    expect(report?.category).toBe("human");
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate report hashes", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitReport(
      dataHash,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    const result = contract.submitReport(
      dataHash,
      "LocationY",
      "tip",
      6,
      60,
      90,
      14,
      "USD",
      2,
      20,
      "labor"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_REPORT_ALREADY_EXISTS);
  });

  it("rejects non-registered caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    contract.registeredPrincipals = new Set();
    const dataHash = new Uint8Array(32).fill(1);
    const result = contract.submitReport(
      dataHash,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects report submission without authority contract", () => {
    const dataHash = new Uint8Array(32).fill(1);
    const result = contract.submitReport(
      dataHash,
      "NoAuth",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid severity", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    const result = contract.submitReport(
      dataHash,
      "LocationX",
      "sighting",
      11,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SEVERITY);
  });

  it("rejects invalid report type", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    const result = contract.submitReport(
      dataHash,
      "LocationX",
      "invalid",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_REPORT_TYPE);
  });

  it("updates a report successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitReport(
      dataHash,
      "OldLocation",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    const result = contract.updateReport(0, "NewLocation", 6);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const report = contract.getReport(0);
    expect(report?.location).toBe("NewLocation");
    expect(report?.severity).toBe(6);
    const update = contract.state.reportUpdates.get(0);
    expect(update?.updateLocation).toBe("NewLocation");
    expect(update?.updateSeverity).toBe(6);
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent report", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateReport(99, "NewLocation", 6);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-reporter", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitReport(
      dataHash,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateReport(0, "NewLocation", 6);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets submission fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.submissionFee).toBe(1000);
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitReport(
      dataHash,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects submission fee change without authority contract", () => {
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct report count", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash1 = new Uint8Array(32).fill(1);
    const dataHash2 = new Uint8Array(32).fill(2);
    contract.submitReport(
      dataHash1,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    contract.submitReport(
      dataHash2,
      "LocationY",
      "tip",
      6,
      60,
      90,
      14,
      "USD",
      2,
      20,
      "labor"
    );
    const result = contract.getReportCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks report existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitReport(
      dataHash,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    const result = contract.checkReportExistence(dataHash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const fakeHash = new Uint8Array(32).fill(3);
    const result2 = contract.checkReportExistence(fakeHash);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects report submission with invalid hash length", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(31).fill(1);
    const result = contract.submitReport(
      dataHash,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_REPORT_HASH);
  });

  it("rejects report submission with max reports exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxReports = 1;
    const dataHash1 = new Uint8Array(32).fill(1);
    contract.submitReport(
      dataHash1,
      "LocationX",
      "sighting",
      5,
      50,
      80,
      7,
      "STX",
      1,
      10,
      "human"
    );
    const dataHash2 = new Uint8Array(32).fill(2);
    const result = contract.submitReport(
      dataHash2,
      "LocationY",
      "tip",
      6,
      60,
      90,
      14,
      "USD",
      2,
      20,
      "labor"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_REPORTS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});