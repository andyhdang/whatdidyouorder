import Card from "../components/Card/Card";
import Button from "../components/Button/Button";
import AddIcon from "../assets/icons/AddIcon";
import CopyIcon from "../assets/icons/CopyIcon";
import DownloadIcon from "../assets/icons/DownloadIcon";
import LinkIcon from "../assets/icons/LinkIcon";
import QrcodeIcon from "../assets/icons/QrcodeIcon";
import Modal from "../components/Modal/Modal";
import Callout from "../components/Callout/Callout";
import EmptyArea from "../components/EmptyArea/EmptyArea";
import InputField from "../components/InputField/InputField";
import EditIcon from "../assets/icons/EditIcon";
import Pill from "../components/Pill/Pill";
import * as XLSX from "xlsx-js-style";

import ShareUrlQRCode from "../components/ShareUrlQRCode";
import Snackbar from "../components/Snackbar/Snackbar";

import React, { useEffect, useState } from "react";

function Summary({
  emojis = [],
  people = [],
  items = [],
  assignments = [],
  taxRate = 0,
  tip = 0,
  tipCalc = "even",
  setActiveTab,
  taxMode = "percent", // new prop
  taxAmount = null, // new prop
  fees = [],
  tipAmountInput = "",
  customTipPercentInput = "",
  tipMode = "percent", // add tipMode prop
  venmoHandle = "",
  payerIdx = null,
  setPayerIdx,
  setVenmoHandle,
  zelleContact = "",
  setZelleContact,
  isSupabaseConfigured = false,
  sharedJoinUrl,
  summaryShareUrl,
  onCreateLiveShare,
}) {
  // Detect if user is coming from a shared URL
  const [, setFromSharedUrl] = useState(false);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isShared = params.get("data");
    const alertKey = "tabby-shared-alert-shown";
    if (isShared && !sessionStorage.getItem(alertKey)) {
      setFromSharedUrl(true);
      sessionStorage.setItem(alertKey, "true");
      setTimeout(() => {
        setWelcomeModalOpen(true);
      }, 100);
    }
  }, []);

  // Calculate subtotal
  const subtotal = items.reduce(
    (sum, item) => sum + (parseFloat(item.price) || 0),
    0
  );
  const taxableSubtotal = items.reduce(
    (sum, item) =>
      item.taxable === false ? sum : sum + (parseFloat(item.price) || 0),
    0
  );
  // Use passed-in taxAmount if in $ mode, else calculate from taxRate
  let effectiveTaxAmount, effectiveTaxRate;
  if (taxMode === "amount") {
    effectiveTaxAmount = parseFloat(taxAmount) || 0;
    effectiveTaxRate =
      taxableSubtotal > 0 ? (effectiveTaxAmount / taxableSubtotal) * 100 : 0;
  } else {
    effectiveTaxRate = parseFloat(taxRate) || 0;
    effectiveTaxAmount = (taxableSubtotal * effectiveTaxRate) / 100;
  }

  const totalFees = fees.reduce(
    (sum, fee) => sum + (parseFloat(fee.amount) || 0),
    0
  );
  const personSubtotals = people.map((_, pIdx) =>
    items.reduce((sum, item, iIdx) => {
      if (assignments[iIdx]?.includes(pIdx)) {
        return sum + (parseFloat(item.price) || 0) / assignments[iIdx].length;
      }
      return sum;
    }, 0)
  );
  const totalAssigned = personSubtotals.reduce((sum, value) => sum + value, 0);
  const feeShareFor = (fee, pIdx) => {
    const amount = parseFloat(fee.amount) || 0;
    if (fee.split === "even") return people.length ? amount / people.length : 0;
    return totalAssigned ? (personSubtotals[pIdx] / totalAssigned) * amount : 0;
  };

  // Calculate tip per person
  let tipPerPerson = Array(people.length).fill(0);
  let totalTip = 0;
  // Determine tip value based on Assign page choices
  if (tipMode === "customPercent" && customTipPercentInput !== "") {
    totalTip = (subtotal * parseFloat(customTipPercentInput)) / 100;
  } else if (tipMode === "amount" && tipAmountInput !== "") {
    totalTip = parseFloat(tipAmountInput) || 0;
  } else if (tipMode === "percent" && typeof tip === "number") {
    totalTip = tip;
  } else {
    totalTip = parseFloat(tip) || 0;
  }

  if (tipCalc === "even" && people.length > 0) {
    tipPerPerson = tipPerPerson.map(() => totalTip / people.length);
  } else if (tipCalc === "proportional" && people.length > 0) {
    // Proportional to subtotal assigned (not per item)
    tipPerPerson = personSubtotals.map((val) =>
      totalAssigned ? (val / totalAssigned) * totalTip : 0
    );
  }

  const effectiveTipPercent = subtotal > 0 ? (totalTip / subtotal) * 100 : 0;

  // Calculate what each person owes
  const personTotals = people.map((person, pIdx) => {
    let itemsOwed = [];
    let total = 0;
    items.forEach((item, iIdx) => {
      if (assignments[iIdx] && assignments[iIdx].includes(pIdx)) {
        const base = (parseFloat(item.price) || 0) / assignments[iIdx].length;
        // Use effectiveTaxRate for per-person tax calculation
        const tax =
          item.taxable === false ? 0 : base * (effectiveTaxRate / 100);
        itemsOwed.push({
          name: item.name,
          base,
          tax,
          tip: 0, // tip is not per item, handled below
          total: base + tax,
          splitWith: assignments[iIdx].length,
          taxable: item.taxable !== false,
        });
        total += base + tax;
      }
    });
    // Add tip once per person for even/proportional tip
    let personTip = 0;
    if (tipCalc === "even") {
      personTip = totalTip / people.length;
      total += personTip;
    } else if (tipCalc === "proportional") {
      personTip = tipPerPerson[pIdx] || 0;
      total += personTip;
    }
    const feeShares = fees.map((f) => ({
      name: f.name,
      amount: feeShareFor(f, pIdx),
    }));
    const personFee = feeShares.reduce((sum, f) => sum + f.amount, 0);
    total += personFee;
    return {
      person,
      itemsOwed,
      total,
      tip: personTip,
      fee: personFee,
      feeShares,
    };
  });

  const grandTotal = personTotals.reduce((sum, p) => sum + p.total, 0);

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMsg, setSnackbarMsg] = useState("");
  const [snackbarType, setSnackbarType] = useState("success");
  const [copySummaryLinkAfterCreation, setCopySummaryLinkAfterCreation] =
    useState(false);

  useEffect(() => {
    if (!copySummaryLinkAfterCreation || !summaryShareUrl) return;

    setCopySummaryLinkAfterCreation(false);
    navigator.clipboard.writeText(summaryShareUrl).then(
      () => {
        setSnackbarType("success");
        setSnackbarMsg("Summary link copied to clipboard!");
        setSnackbarOpen(true);
      },
      (error) => {
        console.error("Failed to copy summary link", error);
        setSnackbarType("error");
        setSnackbarMsg("Couldn't copy the summary link. Please try again.");
        setSnackbarOpen(true);
      }
    );
  }, [copySummaryLinkAfterCreation, summaryShareUrl]);

  const downloadXlsx = async () => {
    const summaryStartRow = 5;
    const summaryEndRow = summaryStartRow + Math.max(people.length - 1, 0);
    const allocationTitleRow = summaryEndRow + 2;
    const allocationHeaderRow = allocationTitleRow + 1;
    const allocationStartRow = allocationHeaderRow + 1;
    const allocationEndRow = allocationStartRow + Math.max(items.length - 1, 0);
    const totalsStartRow = allocationEndRow + 3;
    const tipRow = totalsStartRow + 2;
    const feeCount = fees.length;
    const feeRowStart = totalsStartRow + 3;
    const grandTotalRow = feeRowStart + feeCount;
    const totalColIndex = 4 + feeCount;
    const totalCol = XLSX.utils.encode_col(totalColIndex);
    const summaryColumns = Array.from(
      { length: totalColIndex },
      (_, index) => XLSX.utils.encode_col(index + 1)
    );
    const taxRate = effectiveTaxRate / 100;
    const assignmentStartColumn = XLSX.utils.encode_col(5);
    const assignmentEndColumn = XLSX.utils.encode_col(
      Math.max(people.length + 4, 5)
    );
    const rows = [
      ["Summary by TabbySplit.app"],
      [],
      ["SUMMARY"],
      [
        "Person",
        "Subtotal",
        "Tax",
        "Tip",
        ...fees.map((fee) => fee.name),
        "Total Owed",
      ],
      ...people.map((person) => [
        person,
        ...Array(totalColIndex).fill(""),
      ]),
      [],
      ["ITEM ALLOCATIONS"],
      [
        "Item",
        "Item Price",
        "Taxable",
        "Split Count",
        "Assigned Share",
        ...people,
      ],
      ...items.map((item, itemIndex) => [
        item.name,
        parseFloat(item.price) || 0,
        item.taxable === false ? "No" : "Yes",
        assignments[itemIndex]?.length || 0,
        "",
        ...people.map((_, personIndex) =>
          assignments[itemIndex]?.includes(personIndex) ? "X" : ""
        ),
      ]),
      [],
      [],
      ["Subtotal", ""],
      ["Tax", ""],
      ["Tip", totalTip],
      ...fees.map((fee) => [fee.name, parseFloat(fee.amount) || 0]),
      ["Grand Total", ""],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const setFormula = (cell, formula) => {
      worksheet[cell] = { t: "n", f: formula };
    };
    const setStyle = (cell, style) => {
      worksheet[cell] = { ...worksheet[cell], s: style };
    };
    const bodyFont = { name: "DM Sans", color: { rgb: "FF434343" } };
    const headingFont = {
      name: "Sour Gummy",
      bold: true,
      color: { rgb: "FFFFFFFF" },
    };
    const headerStyle = {
      fill: { fgColor: { rgb: "FFFCE5CD" } },
      font: { name: "DM Sans" },
      alignment: { horizontal: "center" },
    };
    const sectionStyle = {
      fill: { fgColor: { rgb: "FFFF9900" } },
      font: headingFont,
      alignment: { horizontal: "center", vertical: "center" },
    };
    const allocationSectionStyle = {
      fill: { fgColor: { rgb: "FF666666" } },
      font: headingFont,
      alignment: { horizontal: "center", vertical: "center" },
    };
    const allocationHeaderStyle = {
      fill: { fgColor: { rgb: "FFD9D9D9" } },
      font: { name: "DM Sans", color: { rgb: "FF000000" } },
      alignment: { horizontal: "center" },
    };
    const titleStyle = {
      font: { name: "DM Sans", color: { rgb: "FF0000FF" }, underline: true },
      alignment: { horizontal: "left" },
    };
    const currencyStyle = {
      font: bodyFont,
      numFmt: '$#,##0.00',
      alignment: { horizontal: "center" },
    };
    const totalOwedStyle = {
      font: { name: "DM Sans", bold: true, color: { rgb: "FFFF9900" } },
      numFmt: '$#,##0.00',
      alignment: { horizontal: "center" },
    };
    const bodyStyle = { font: bodyFont };
    const assignmentStyle = {
      font: { name: "DM Sans", sz: 12, color: { rgb: "FF434343" } },
      alignment: { horizontal: "center" },
    };

    items.forEach((_, index) => {
      const sheetRow = allocationStartRow + index;
      setFormula(
        `D${sheetRow}`,
        `COUNTIF(${assignmentStartColumn}${sheetRow}:${assignmentEndColumn}${sheetRow},"X")`
      );
      setFormula(`E${sheetRow}`, `IF(D${sheetRow}=0,0,B${sheetRow}/D${sheetRow})`);
      setStyle(`A${sheetRow}`, bodyStyle);
      setStyle(`B${sheetRow}`, currencyStyle);
      setStyle(`C${sheetRow}`, {
        ...bodyStyle,
        alignment: { horizontal: "center" },
      });
      setStyle(`D${sheetRow}`, {
        ...bodyStyle,
        alignment: { horizontal: "center" },
      });
      setStyle(`E${sheetRow}`, currencyStyle);
      people.forEach((_, personIndex) =>
        setStyle(
          `${XLSX.utils.encode_col(personIndex + 5)}${sheetRow}`,
          assignmentStyle
        )
      );
    });
    people.forEach((_, index) => {
      const sheetRow = summaryStartRow + index;
      const personColumn = XLSX.utils.encode_col(index + 5);
      const tipFormula =
        tipCalc === "even"
          ? `$B$${tipRow}/${people.length || 1}`
          : `IF(SUM($B$${summaryStartRow}:$B$${summaryEndRow})=0,0,B${sheetRow}/SUM($B$${summaryStartRow}:$B$${summaryEndRow})*$B$${tipRow})`;
      setFormula(
        `B${sheetRow}`,
        `SUMIF(${personColumn}$${allocationStartRow}:${personColumn}$${allocationEndRow},"X",$E$${allocationStartRow}:$E$${allocationEndRow})`
      );
      setFormula(
        `C${sheetRow}`,
        `SUMPRODUCT((${personColumn}$${allocationStartRow}:${personColumn}$${allocationEndRow}="X")*($C$${allocationStartRow}:$C$${allocationEndRow}="Yes")*$E$${allocationStartRow}:$E$${allocationEndRow})*${taxRate}`
      );
      setFormula(`D${sheetRow}`, tipFormula);
      fees.forEach((fee, feeIndex) => {
        setFormula(
          `${XLSX.utils.encode_col(4 + feeIndex)}${sheetRow}`,
          fee.split === "even"
            ? `$B$${feeRowStart + feeIndex}/${people.length}`
            : `IF(SUM($B$${summaryStartRow}:$B$${summaryEndRow})=0,0,B${sheetRow}/SUM($B$${summaryStartRow}:$B$${summaryEndRow})*$B$${feeRowStart + feeIndex})`
        );
      });
      const feeColumns = summaryColumns.slice(3, -1);
      setFormula(
        `${totalCol}${sheetRow}`,
        ["B", "C", "D", ...feeColumns].map((column) => `${column}${sheetRow}`).join("+")
      );
      summaryColumns.forEach((column) =>
        setStyle(`${column}${sheetRow}`, currencyStyle)
      );
      setStyle(`${totalCol}${sheetRow}`, totalOwedStyle);
      setStyle(`A${sheetRow}`, bodyStyle);
    });
    setFormula(
      `B${totalsStartRow}`,
      `SUM($B$${summaryStartRow}:$B$${summaryEndRow})`
    );
    setFormula(
      `B${totalsStartRow + 1}`,
      `SUM($C$${summaryStartRow}:$C$${summaryEndRow})`
    );
    setFormula(
      `B${grandTotalRow}`,
      `SUM($${totalCol}$${summaryStartRow}:$${totalCol}$${summaryEndRow})`
    );

    const lastColumn = assignmentEndColumn;
    worksheet["!merges"] = [
      { s: { r: 2, c: 0 }, e: { r: 2, c: totalColIndex } },
      {
        s: { r: allocationTitleRow - 1, c: 0 },
        e: { r: allocationTitleRow - 1, c: lastColumn.charCodeAt(0) - 65 },
      },
    ];
    setStyle("A1", titleStyle);
    worksheet.A1.l = { Target: "https://tabbysplit.app" };
    setStyle("A3", sectionStyle);
    setStyle(`A${allocationTitleRow}`, allocationSectionStyle);
    [4, allocationHeaderRow].forEach((rowNumber) => {
      const endColumn =
        rowNumber === 4 ? totalColIndex : lastColumn.charCodeAt(0) - 65;
      for (let column = 0; column <= endColumn; column += 1) {
        setStyle(
          `${XLSX.utils.encode_col(column)}${rowNumber}`,
          rowNumber === allocationHeaderRow ? allocationHeaderStyle : headerStyle
        );
      }
    });
    setStyle("A1", titleStyle);
    for (let rowNumber = totalsStartRow; rowNumber <= grandTotalRow; rowNumber += 1) {
      setStyle(`A${rowNumber}`, {
        font: { name: "DM Sans", bold: true, color: { rgb: "FF666666" } },
      });
      setStyle(`B${rowNumber}`, currencyStyle);
    }
    worksheet["!cols"] = [
      { wch: 16.25 },
      { wch: 14 },
      { wch: 13.88 },
      { wch: 14.63 },
      ...Array.from(
        { length: Math.max(people.length + 1, feeCount + 1) },
        () => ({ wch: 14.63 })
      ),
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Summary");
    workbook.Workbook = {
      CalcPr: { calcMode: "auto", fullCalcOnLoad: true, forceFullCalc: true },
    };
    const { default: ExcelJS } = await import("exceljs");
    const exportWorkbook = new ExcelJS.Workbook();
    await exportWorkbook.xlsx.load(
      XLSX.write(workbook, { bookType: "xlsx", type: "array" })
    );
    exportWorkbook.calcProperties.fullCalcOnLoad = true;
    const exportSheet = exportWorkbook.getWorksheet("Summary");
    people.forEach((_, personIndex) => {
      const column = XLSX.utils.encode_col(personIndex + 5);
      const range = `${column}${allocationStartRow}:${column}${allocationEndRow}`;
      exportSheet.dataValidations.add(range, {
        type: "list",
        allowBlank: true,
        formulae: ['"X"'],
      });
      exportSheet.addConditionalFormatting({
        ref: range,
        rules: [
          {
            type: "expression",
            formulae: [`${column}${allocationStartRow}="X"`],
            style: { font: { color: { argb: "FF000000" } } },
          },
          {
            type: "expression",
            formulae: [`${column}${allocationStartRow}=""`],
            style: { font: { color: { argb: "FF666666" } } },
          },
        ],
      });
    });
    const blob = new Blob([await exportWorkbook.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tabbysplit-summary.xlsx";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSnackbarMsg("Spreadsheet download started!");
    setSnackbarOpen(true);
  };

  const cleanVenmoHandle = venmoHandle.trim().replace(/^@+/, "");
  const validVenmoHandle = /^[A-Za-z0-9_-]{5,30}$/.test(cleanVenmoHandle);
  const venmoParams = (amount, itemsOwed = []) => {
    const suffix = " (TabbySplit)";
    let names = itemsOwed.map((i) => i.name).filter(Boolean).join(", ");
    const max = 250 - suffix.length;
    if (names.length > max) names = `${names.slice(0, max - 3).trimEnd()}...`;
    const note = names ? `${names}${suffix}` : "Bill split via TabbySplit";
    return `txn=pay&recipients=${encodeURIComponent(cleanVenmoHandle)}&amount=${amount.toFixed(2)}&note=${encodeURIComponent(note)}`;
  };
  const venmoWebUrl = (amount, itemsOwed) =>
    `https://account.venmo.com/pay?${venmoParams(amount, itemsOwed)}`;
  const venmoAppUrl = (amount, itemsOwed) =>
    `venmo://paycharge?${venmoParams(amount, itemsOwed)}`;
  const openVenmo = (event, amount, itemsOwed) => {
    if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return;
    // On mobile, try the Venmo app first and fall back to the web page if it doesn't open.
    event.preventDefault();
    const fallback = setTimeout(() => {
      if (!document.hidden) window.location.href = venmoWebUrl(amount, itemsOwed);
    }, 1500);
    const cancel = () => {
      if (document.hidden) clearTimeout(fallback);
    };
    document.addEventListener("visibilitychange", cancel, { once: true });
    window.location.href = venmoAppUrl(amount, itemsOwed);
  };


  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [draftPayer, setDraftPayer] = useState("");
  const [draftVenmo, setDraftVenmo] = useState("");
  const [draftZelle, setDraftZelle] = useState("");
  const [showVenmoInput, setShowVenmoInput] = useState(false);
  const [showZelleInput, setShowZelleInput] = useState(false);
  const formatZelle = (value) => {
    const v = value.trim();
    if (v.includes("@") || /[a-z]/i.test(v)) return v;
    const d = v.replace(/\D/g, "");
    const n = d.length === 11 && d[0] === "1" ? d.slice(1) : d;
    if (n.length !== 10) return v;
    return `${d.length === 11 ? "+1 " : ""}(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`;
  };
  const cleanZelle = formatZelle(zelleContact);
  const isValidZelle = (value) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ||
    /^\+?[\d\s().-]{10,15}$/.test(value.trim());
  const validZelle = isValidZelle(cleanZelle);
  const draftZelleClean = draftZelle.trim();
  const draftVenmoClean = draftVenmo.trim().replace(/^@+/, "");
  const draftVenmoValid = /^[A-Za-z0-9_-]{5,30}$/.test(draftVenmoClean);
  const draftInvalid =
    (showVenmoInput && draftVenmoClean !== "" && !draftVenmoValid) ||
    (showZelleInput && draftZelleClean !== "" && !isValidZelle(draftZelleClean));
  const openPaymentModal = () => {
    setDraftPayer(people[payerIdx] === undefined ? "" : String(payerIdx));
    setDraftVenmo(venmoHandle);
    setDraftZelle(zelleContact);
    setShowVenmoInput(validVenmoHandle);
    setShowZelleInput(validZelle);
    setPaymentModalOpen(true);
  };

  return (
    <main className="summary-page">
      <h2>Summary</h2>
      <Modal open={welcomeModalOpen} onClose={() => setWelcomeModalOpen(false)}>
        <div
          style={{ padding: "2em 1.5em", textAlign: "center" }}
        >
          <h3 style={{ marginTop: 0 }}>
            Tabby did the math to split your bill. Let's see the damage!
          </h3>
          <Button
            label="See Summary"
            onClick={() => setWelcomeModalOpen(false)}
            style={{ marginTop: 24 }}
          />
        </div>
      </Modal>
      {people[payerIdx] !== undefined ? (
        <div className="settle-panel">
          <div className="settle-panel-header">
            <button
              type="button"
              className="copy-chip"
              aria-label="Edit settling methods"
              title="Edit settling methods"
              onClick={openPaymentModal}
            >
              Settle up
              <EditIcon size={16} color="currentColor" />
            </button>
          </div>
          <div className="summary-line">
            <span>Paid by</span>
            <strong>{people[payerIdx]}</strong>
          </div>
          {validVenmoHandle && (
            <div className="summary-line">
              <span>Venmo</span>
              <button
                type="button"
                className="copy-chip"
                aria-label={`Copy Venmo @${cleanVenmoHandle}`}
                title="Copy Venmo"
                onClick={() => {
                  navigator.clipboard.writeText(`@${cleanVenmoHandle}`);
                  setSnackbarType("success");
                  setSnackbarMsg("Venmo username copied!");
                  setSnackbarOpen(true);
                }}
              >
                <strong>@{cleanVenmoHandle}</strong>
                <CopyIcon size={16} />
              </button>
            </div>
          )}
          {validZelle && (
            <div className="summary-line">
              <span>Zelle</span>
              <button
                type="button"
                className="copy-chip"
                aria-label={`Copy Zelle ${cleanZelle}`}
                title="Copy Zelle"
                onClick={() => {
                  navigator.clipboard.writeText(cleanZelle);
                  setSnackbarType("success");
                  setSnackbarMsg("Zelle contact copied!");
                  setSnackbarOpen(true);
                }}
              >
                <strong>{cleanZelle}</strong>
                <CopyIcon size={16} />
              </button>
            </div>
          )}
        </div>
      ) : (
        people.length > 0 &&
        setPayerIdx && (
          <Button
            label="Add Settle Methods"
            icon={<AddIcon width={20} height={20} style={{ color: "inherit" }} />}
            className="secondary"
            onClick={openPaymentModal}
            style={{ margin: "1em 0" }}
          />
        )
      )}
      <Modal open={paymentModalOpen} onClose={() => setPaymentModalOpen(false)}>
        <div
          style={{ padding: "1.5em", textAlign: "left" }}
        >
          <h3 style={{ marginTop: 0 }}>How should people settle up with you?</h3>
          <div id="payer-label" className="input-label">
            Who paid the bill?
          </div>
          <div
            role="group"
            aria-labelledby="payer-label"
            style={{ marginBottom: "1em" }}
          >
            {people.map((person, i) => (
              <Pill
                key={i}
                label={`${emojis[i] ? emojis[i] + " " : ""}${person}`}
                selected={draftPayer === String(i)}
                onClick={() =>
                  setDraftPayer(draftPayer === String(i) ? "" : String(i))
                }
              />
            ))}
          </div>
          {draftPayer !== "" && (
            <>
              <div className="input-label">Add a way to pay (optional)</div>
              <div style={{ marginBottom: "0.5em" }}>
                <Pill
                  label="Venmo"
                  selected={showVenmoInput}
                  onClick={() => {
                    if (showVenmoInput) setDraftVenmo("");
                    setShowVenmoInput(!showVenmoInput);
                  }}
                />
                <Pill
                  label="Zelle"
                  selected={showZelleInput}
                  onClick={() => {
                    if (showZelleInput) setDraftZelle("");
                    setShowZelleInput(!showZelleInput);
                  }}
                />
              </div>
              {showVenmoInput && (
                <InputField
                  label="Venmo username"
                  description="TabbySplit will never ask for your Venmo password."
                  placeholder="@username"
                  name="venmo-handle"
                  value={draftVenmo}
                  onChange={(e) => setDraftVenmo(e.target.value)}
                  error={
                    draftVenmoClean && !draftVenmoValid
                      ? "Enter a valid Venmo username (5-30 letters, numbers, - or _)"
                      : undefined
                  }
                />
              )}
              {showZelleInput && (
                <InputField
                  label="Zelle phone or email"
                  placeholder="name@example.com or 555-123-4567"
                  name="zelle-contact"
                  value={draftZelle}
                  onChange={(e) => setDraftZelle(e.target.value)}
                  error={
                    draftZelleClean && !isValidZelle(draftZelleClean)
                      ? "Enter a valid email or phone number"
                      : undefined
                  }
                />
              )}
            </>
          )}
          <div
            style={{
              display: "flex",
              gap: "0.25em",
              marginTop: "1.5em",
              justifyContent: "flex-end",
            }}
          >
            <Button
              label="Cancel"
              className="tertiary"
              onClick={() => setPaymentModalOpen(false)}
            />
            <Button
              label="Save"
              disabled={draftPayer !== "" && draftInvalid}
              onClick={() => {
                if (draftPayer === "") {
                  setPayerIdx(null);
                  setVenmoHandle("");
                  setZelleContact("");
                } else {
                  setPayerIdx(Number(draftPayer));
                  setVenmoHandle(showVenmoInput ? draftVenmoClean : "");
                  setZelleContact(showZelleInput ? formatZelle(draftZelleClean) : "");
                }
                setPaymentModalOpen(false);
              }}
            />
          </div>
        </div>
      </Modal>
      {/* Alert dialog shown instead of Callout for shared URL message */}
      {personTotals.every((p) => p.itemsOwed.length === 0) && (
        <EmptyArea
          text="Assign people to items to calculate total owed for each person."
          buttonLabel="Go to Assign"
          onButtonClick={() => setActiveTab && setActiveTab(3)}
        />
      )}
      {items.length > 0 &&
        assignments.some((a) => a && a.length > 0) &&
        assignments.some((a) => !a || a.length === 0) && (
          <Callout type="warning">
            Not all items have been assigned to a person
          </Callout>
        )}
      {personTotals.map(({ person, itemsOwed, tip, fee, feeShares }, idx) => {
        const personSubtotal = itemsOwed.reduce(
          (sum, item) => sum + item.base,
          0
        );
        const personTax = itemsOwed.reduce((sum, item) => sum + item.tax, 0);
        const personTotalOwed = personSubtotal + personTax + tip + fee;
        return (
          <Card
            key={idx}
            heading={`${emojis[idx] ? emojis[idx] + " " : ""}${person}`}
            className="custom-card-list"
          >
            <ul className="summary-lines">
              {itemsOwed.map((item, i) => (
                <li key={i} className="summary-line">
                  <span>
                    {item.name}
                    {(!item.taxable || item.splitWith > 1) && (
                      <span className="summary-note">
                        {" "}
                        {[
                          !item.taxable && "tax-exempt",
                          item.splitWith > 1 && `split ${item.splitWith} ways`,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    )}
                  </span>
                  <span>${item.base.toFixed(2)}</span>
                </li>
              ))}
            </ul>
            <div className="summary-lines summary-breakdown">
              <div className="summary-line">
                <span>Subtotal</span>
                <span>${personSubtotal.toFixed(2)}</span>
              </div>
              <div className="summary-line">
                <span>Tax ({effectiveTaxRate.toFixed(2)}%)</span>
                <span>${personTax.toFixed(2)}</span>
              </div>
              <div className="summary-line">
                <span>
                  Tip ({effectiveTipPercent.toFixed(2)}%)
                  <span className="summary-note">
                    {" "}
                    split {tipCalc === "even" ? "evenly" : "proportionally"}
                  </span>
                </span>
                <span>
                  $
                  {tipCalc === "even"
                    ? (totalTip / people.length).toFixed(2)
                    : tip.toFixed(2)}
                </span>
              </div>
              {feeShares.map((feeShare, i) => (
                <div key={i} className="summary-line">
                  <span>
                    {feeShare.name}
                    <span className="summary-note">
                      {" "}
                      split {fees[i]?.split === "even" ? "evenly" : "proportionally"}
                    </span>
                  </span>
                  <span>${feeShare.amount.toFixed(2)}</span>
                </div>
              ))}
              <div className="summary-line summary-total text-highlight">
                <span>Total owed</span>
                <button
                  type="button"
                  className="copy-chip"
                  aria-label={`Copy ${person}'s amount owed $${personTotalOwed.toFixed(2)}`}
                  title="Copy amount owed"
                  onClick={() => {
                    const amountOwed = `$${personTotalOwed.toFixed(2)}`;
                    navigator.clipboard.writeText(amountOwed);
                    setSnackbarMsg(`${amountOwed} copied for ${person}!`);
                    setSnackbarOpen(true);
                  }}
                >
                  ${personTotalOwed.toFixed(2)}
                  <CopyIcon size={18} />
                </button>
              </div>
              {people[payerIdx] !== undefined &&
                validVenmoHandle &&
                personTotalOwed > 0 &&
                idx !== payerIdx && (
                <div style={{ marginTop: "0.75em" }}>
                  <a
                    href={venmoWebUrl(personTotalOwed, itemsOwed)}
                    onClick={(event) =>
                      openVenmo(event, personTotalOwed, itemsOwed)
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="venmo-btn"
                  >
                    Settle on Venmo
                  </a>
                </div>
              )}
            </div>
          </Card>
        );
      })}
      <div style={{ marginTop: "2em", marginBottom: "2em" }}>
        <div style={{ fontWeight: 400, fontSize: "1em", opacity: 0.6 }}>
          Subtotal: ${subtotal.toFixed(2)}
          <br />
          Total Tax ({effectiveTaxRate.toFixed(2)}%): $
          {effectiveTaxAmount.toFixed(2)}
          <br />
          Total Tip ({effectiveTipPercent.toFixed(2)}%): ${totalTip.toFixed(2)}
          {fees.map((f, i) => (
            <React.Fragment key={i}>
              <br />
              {f.name}: ${(parseFloat(f.amount) || 0).toFixed(2)}
            </React.Fragment>
          ))}
        </div>
        <div style={{ fontWeight: 700, fontSize: "1.5em", marginTop: "0.4em" }}>
          Grand Total: ${(subtotal + effectiveTaxAmount + totalTip + totalFees).toFixed(2)}
        </div>
      </div>
      {(() => {
        // Remove rounding for validation calculations
        const sumSubtotals = personTotals.reduce(
          (sum, p) => sum + p.itemsOwed.reduce((s, i) => s + i.base, 0),
          0
        );
        const sumTax = personTotals.reduce(
          (sum, p) =>
            sum +
            p.itemsOwed.reduce((s, i) => s + i.tax, 0),
          0
        );
        const sumTip = personTotals.reduce((sum, p) => sum + p.tip, 0);
        const sumFees = personTotals.reduce((sum, p) => sum + p.fee, 0);
        const sumTotalOwed = personTotals.reduce((sum, p) => sum + p.total, 0);
        const errors = [];
        const allAssigned =
          items.length > 0 && assignments.every((a) => a && a.length > 0);
        if (Math.abs(sumSubtotals - subtotal) >= 0.01) {
          errors.push(
            "Individual subtotals do not add up to the total subtotal."
          );
        }
        if (Math.abs(sumTax - effectiveTaxAmount) >= 0.01) {
          errors.push("Individual tax amounts do not add up to the total tax.");
        }
        if (Math.abs(sumTip - totalTip) >= 0.01) {
          errors.push("Individual tips do not add up to the total tip.");
        }
        if (Math.abs(sumFees - totalFees) >= 0.01) {
          errors.push("Individual fees do not add up to the total fees.");
        }
        if (Math.abs(sumTotalOwed - grandTotal) >= 0.01) {
          errors.push(
            "Individual totals owed do not add up to the grand total."
          );
        }
        if (
          errors.length > 0 ||
          people.length === 0 ||
          items.length === 0 ||
          !allAssigned
        ) {
          if (errors.length > 0) {
            return (
              <Callout type="error">
                {errors.map((err, i) => (
                  <div key={i}>{err}</div>
                ))}
              </Callout>
            );
          }
          return null;
        }
        return (
          <>
            <Callout type="success">
              All calculations match! Subtotals, tax, tip, and total owed add
              up. Choose one of the options below to share with your group.
            </Callout>
            {(taxMode === "percent" && effectiveTaxRate === 0) ||
            (taxMode === "amount" && effectiveTaxAmount === 0) ? (
              <Callout type="warning">
                Tax rate is at 0%. Add tax rate in Items tab
              </Callout>
            ) : null}
          </>
        );
      })()}
      <div style={{ height: "2em" }}></div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "1em",
          maxWidth: 320,
          margin: "0 auto",
          alignItems: "center",
        }}
      >
        {isSupabaseConfigured && (
          <Button
            label="Share Summary"
            icon={<LinkIcon size={18} style={{ verticalAlign: "middle" }} />}
            onClick={() => {
              if (summaryShareUrl) {
                navigator.clipboard.writeText(summaryShareUrl).then(
                  () => {
                    setSnackbarType("success");
                    setSnackbarMsg("Summary link copied to clipboard!");
                    setSnackbarOpen(true);
                  },
                  (error) => {
                    console.error("Failed to copy summary link", error);
                    setSnackbarType("error");
                    setSnackbarMsg(
                      "Couldn't copy the summary link. Please try again."
                    );
                    setSnackbarOpen(true);
                  }
                );
              } else {
                setCopySummaryLinkAfterCreation(true);
                onCreateLiveShare().catch((error) => {
                  setCopySummaryLinkAfterCreation(false);
                  setSnackbarType("error");
                  setSnackbarMsg(
                    `Couldn't create the summary link: ${error.message}`
                  );
                  setSnackbarOpen(true);
                });
              }
            }}
          />
        )}
        {isSupabaseConfigured && (
          <>
            {sharedJoinUrl && (
              <Button
                label="Show QR Code"
                icon={<QrcodeIcon size={18} style={{ verticalAlign: "middle" }} />}
                className="secondary"
                onClick={() => setQrModalOpen(true)}
              />
            )}
          </>
        )}
        <Button
          label="Download Spreadsheet"
          icon={<DownloadIcon size={18} style={{ verticalAlign: "middle" }} />}
          className="secondary"
          onClick={downloadXlsx}
        />
        <Button
          label="Split Another Bill"
          className="tertiary"
          onClick={() => {
            window.open(
              window.location.origin + window.location.pathname,
              "_blank"
            );
          }}
        />
        <Snackbar
          open={snackbarOpen}
          message={snackbarMsg}
          type={snackbarType}
          onClose={() => setSnackbarOpen(false)}
        />
        <Modal open={qrModalOpen} onClose={() => setQrModalOpen(false)}>
          <ShareUrlQRCode url={sharedJoinUrl} />
        </Modal>
      </div>
    </main>
  );
}

export default Summary;
