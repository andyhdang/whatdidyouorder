import { pickEmojis } from "./emojis";
import { useState, useEffect, useRef, useCallback } from "react";
import LZString from "lz-string";
import { Analytics } from "@vercel/analytics/react";

import TabGroup from "./components/TabGroup/TabGroup";
import People from "./pages/People";
import Items from "./pages/Items";
import Assign from "./pages/Assign";
import Summary from "./pages/Summary";
import UploadReceipt from "./pages/UploadReceipt";
import Card from "./components/Card/Card";
import Footer from "./components/Footer/Footer";
import Modal from "./components/Modal/Modal";
import Button from "./components/Button/Button";
import InputField from "./components/InputField/InputField";
import logo from "./assets/logos/logo.png";
import logoBlurple from "./assets/logos/logo-blurple.png";
import {
  createSharedSplit,
  isSupabaseConfigured,
  joinSharedSplit,
  supabase,
} from "./lib/supabase";
import "./App.css";

const tabs = ["Receipt", "Items", "People", "Assign", "Summary"];

function App() {
  const [sharedSplit, setSharedSplit] = useState(null);
  const [sharedSplitModal, setSharedSplitModal] = useState(null);
  const [sharedSplitJoinCode, setSharedSplitJoinCode] = useState("");
  const [sharedSplitName, setSharedSplitName] = useState("");
  const [sharedSplitError, setSharedSplitError] = useState("");
  const [sharedSplitBusy, setSharedSplitBusy] = useState(false);
  const remoteStateRef = useRef("");
  const syncTimerRef = useRef(null);
  // Tip input states for Assign/Summary
  const [tipAmountInput, setTipAmountInput] = useState("");
  const [customTipPercentInput, setCustomTipPercentInput] = useState("");
  // Load state from URL if present
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const compressed = params.get("data");
    const splitCode = params.get("split");
    if (splitCode && params.get("tab") !== "summary") {
      setSharedSplitJoinCode(splitCode.toUpperCase());
      setSharedSplitModal("join");
    }
    if (compressed) {
      try {
        const raw = LZString.decompressFromEncodedURIComponent(compressed);
        if (raw) {
          const state = JSON.parse(raw);
          if (state.people) {
            setPeople(state.people);
            setEmojis(
              Array.isArray(state.emojis) && state.emojis.length
                ? state.emojis
                : pickEmojis(state.people.length)
            );
          }
          if (state.items) setItems(state.items);
          if (Array.isArray(state.fees)) setFees(state.fees);
          if (state.assignments) setAssignments(state.assignments);
          if (state.taxMode === "amount") {
            setTaxRate({
              value: state.taxRate || "",
              mode: "amount",
              amount: state.taxAmount || "",
            });
          } else {
            setTaxRate({ value: state.taxRate || "", mode: "percent" });
          }
          // Restore tip mode and value
          if (state.tipMode === "amount") {
            setTipMode("amount");
            setTipAmountInput(state.tipAmount || state.tipAmountInput || "");
            setTip(state.tipAmount || state.tipAmountInput || "");
          } else if (state.tipMode === "customPercent") {
            setTipMode("customPercent");
            setCustomTipPercentInput(
              state.tipPercent || state.customTipPercentInput || ""
            );
            setTip("");
          } else {
            setTipMode(state.tipMode || "percent");
            setTip(state.tip !== undefined ? state.tip : "");
          }
          if (state.tip !== undefined) setTip(state.tip);
          if (state.tipCalc) setTipCalc(state.tipCalc);
          // Optionally handle taxMode and taxAmount if you store them in state
          setActiveTab(4); // Go straight to Summary tab
        }
      } catch (e) {
        // Optionally show error to user
        console.error("Failed to load shared data from URL", e);
      }
    }
  }, []);
  const [activeTab, setActiveTab] = useState(0);
  const [people, setPeople] = useState([]);
  const [emojis, setEmojis] = useState([]);
  const [items, setItems] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [taxRate, setTaxRate] = useState({
    value: "",
    amount: "",
    mode: "amount",
  });
  const [fees, setFees] = useState([]);
  const [tip, setTip] = useState("");
  const [tipCalc, setTipCalc] = useState("even");
  const [tipMode, setTipMode] = useState("percent");
  const [tipPreset, setTipPreset] = useState(0);
  const [venmoHandle, setVenmoHandle] = useState("");
  const [payerIdx, setPayerIdx] = useState(null);
  const [zelleContact, setZelleContact] = useState("");

  const sharedState = {
    people,
    emojis,
    items,
    assignments,
    taxRate,
    fees,
    tip,
    tipCalc,
    tipMode,
    tipPreset,
    tipAmountInput,
    customTipPercentInput,
    venmoHandle,
    payerIdx,
    zelleContact,
  };

  const applySharedState = useCallback((state) => {
    if (Array.isArray(state.people)) setPeople(state.people);
    if (Array.isArray(state.emojis)) setEmojis(state.emojis);
    if (Array.isArray(state.items)) setItems(state.items);
    if (Array.isArray(state.assignments)) setAssignments(state.assignments);
    if (state.taxRate !== undefined) setTaxRate(state.taxRate);
    if (Array.isArray(state.fees)) setFees(state.fees);
    if (state.tip !== undefined) setTip(state.tip);
    if (state.tipCalc) setTipCalc(state.tipCalc);
    if (state.tipMode) setTipMode(state.tipMode);
    if (state.tipPreset !== undefined) setTipPreset(state.tipPreset);
    if (state.tipAmountInput !== undefined) setTipAmountInput(state.tipAmountInput);
    if (typeof state.venmoHandle === "string") setVenmoHandle(state.venmoHandle);
    if (state.payerIdx !== undefined) setPayerIdx(state.payerIdx);
    if (typeof state.zelleContact === "string") setZelleContact(state.zelleContact);
    if (state.customTipPercentInput !== undefined) {
      setCustomTipPercentInput(state.customTipPercentInput);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const splitCode = params.get("split");
    if (!splitCode || params.get("tab") !== "summary") return;

    const loadSharedSummary = async () => {
      setSharedSplitBusy(true);
      setSharedSplitError("");
      try {
        const split = await joinSharedSplit(splitCode);
        remoteStateRef.current = JSON.stringify(split.state);
        applySharedState(split.state);
        setSharedSplit(split);
        setActiveTab(4);
      } catch (error) {
        setSharedSplitError(error.message);
      } finally {
        setSharedSplitBusy(false);
      }
    };

    loadSharedSummary();
  }, [applySharedState]);

  const sharedStateJson = JSON.stringify(sharedState);

  useEffect(() => {
    if (!sharedSplit || remoteStateRef.current === sharedStateJson) return;

    clearTimeout(syncTimerRef.current);
    remoteStateRef.current = sharedStateJson;
    syncTimerRef.current = setTimeout(async () => {
      const { error } = await supabase
        .from("shared_splits")
        .update({
          state: JSON.parse(sharedStateJson),
          updated_at: new Date().toISOString(),
        })
        .eq("id", sharedSplit.id);

      if (error) {
        remoteStateRef.current = "";
        setSharedSplitError(`Couldn't sync changes: ${error.message}`);
      }
    }, 350);

    return () => clearTimeout(syncTimerRef.current);
  }, [sharedSplit, sharedStateJson]);

  useEffect(() => {
    if (!sharedSplit || !supabase) return undefined;

    const channel = supabase
      .channel(`shared-split-${sharedSplit.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "shared_splits",
          filter: `id=eq.${sharedSplit.id}`,
        },
        (payload) => {
          const state = payload.new.state;
          if (!state) return;
          remoteStateRef.current = JSON.stringify(state);
          applySharedState(state);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [applySharedState, sharedSplit]);

  const createLiveSplit = async ({ rethrow = false } = {}) => {
    setSharedSplitBusy(true);
    setSharedSplitError("");
    try {
      const split = await createSharedSplit(sharedState);
      remoteStateRef.current = JSON.stringify(split.state);
      setSharedSplit(split);
      setSharedSplitModal(null);
    } catch (error) {
      setSharedSplitError(error.message);
      if (rethrow) throw error;
    } finally {
      setSharedSplitBusy(false);
    }
  };

  const joinLiveSplit = async (code, name) => {
    setSharedSplitBusy(true);
    setSharedSplitError("");
    try {
      const split = await joinSharedSplit(code);
      const state = split.state;
      const normalizedName = name.trim();
      const nextState = state.people?.includes(normalizedName)
        ? state
        : {
            ...state,
            people: [...(state.people || []), normalizedName],
            emojis: [
              ...(state.emojis || []),
              ...pickEmojis(1, state.emojis || []),
            ],
          };
      remoteStateRef.current = JSON.stringify(state);
      applySharedState(nextState);
      setSharedSplit(split);
      setSharedSplitModal(null);
      setSharedSplitName("");
      const destination = new URLSearchParams(window.location.search).get("tab");
      setActiveTab(destination === "summary" ? 4 : 3);
    } catch (error) {
      setSharedSplitError(error.message);
    } finally {
      setSharedSplitBusy(false);
    }
  };

  const isJoinModal = sharedSplitModal === "join";
  const sharedSplitValid = isJoinModal
    ? sharedSplitJoinCode.trim().length > 0 && sharedSplitName.trim().length > 0
    : true;
  const closeSharedSplitModal = () => {
    if (sharedSplitBusy) return;
    setSharedSplitError("");
    setSharedSplitName("");
    setSharedSplitModal(null);
  };

  const sharedJoinUrl = sharedSplit
    ? `${window.location.origin}${window.location.pathname}?split=${sharedSplit.join_code}`
    : "";
  const summaryShareUrl = sharedJoinUrl
    ? `${sharedJoinUrl}&tab=summary`
    : "";

  // Keep assignments array in sync with items
  if (assignments.length !== items.length) {
    setAssignments(items.map((_, idx) => assignments[idx] || []));
  }

  // Convert taxRate and tip to numbers for calculations
  // Helper: get tax mode and value for Summary
  let taxMode = "percent";
  let taxAmount = null;
  let taxRateNum = 0;
  if (typeof taxRate === "object") {
    if (taxRate.mode === "amount") {
      taxMode = "amount";
      taxAmount = taxRate.amount;
      taxRateNum = parseFloat(taxRate.value) || 0;
    } else {
      taxMode = "percent";
      taxRateNum = parseFloat(taxRate.value) || 0;
    }
  } else {
    taxMode = "percent";
    taxRateNum = parseFloat(taxRate) || 0;
  }
  const tipNum = parseFloat(tip) || 0;

  // Detect dark mode and update on theme change
  const [isDarkMode, setIsDarkMode] = useState(
    window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
  );

  // Listen for theme changes
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => setIsDarkMode(mediaQuery.matches);
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  return (
    <main>
      <a
        href={window.location.origin + window.location.pathname}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={0}
        aria-label="Open a new blank TabbySplit tab"
        style={{ display: "inline-block" }}
      >
        <img
          src={isDarkMode ? logoBlurple : logo}
          alt="Tabby Split Logo"
          style={{ height: "100px", marginBottom: "0rem", cursor: "pointer" }}
        />
      </a>
      <h1>TabbySplit</h1>
      <p style={{ marginBottom: "2.5rem" }}>Split the bill, purrfectly.</p>
      <TabGroup tabs={tabs} activeTab={activeTab} onTabChange={setActiveTab} />
      <div
        style={{
          maxWidth: "700px",
          width: "90vw",
          minWidth: "300px",
          margin: "0 auto",
        }}
      >
        <Card>
          {activeTab === 0 && (
            <UploadReceipt
              isSupabaseConfigured={isSupabaseConfigured}
              onJoinSharedSplit={(code) => {
                setSharedSplitJoinCode(code);
                setSharedSplitError("");
                setSharedSplitModal("join");
              }}
              onNext={({ extractedItems, extractedTaxAmount }) => {
                if (Array.isArray(extractedItems) && extractedItems.length > 0) {
                  setItems(extractedItems);
                }
                if (extractedTaxAmount !== null) {
                  setTaxRate({
                    value: "",
                    mode: "amount",
                    amount: extractedTaxAmount,
                  });
                }
                setActiveTab(1);
              }}
            />
          )}
          {activeTab === 1 && (
            <Items
              items={items}
              setItems={setItems}
              taxRate={taxRate}
              setTaxRate={setTaxRate}
              fees={fees}
              setFees={setFees}
              tip={tip}
              setTip={setTip}
              tipCalc={tipCalc}
              setTipCalc={setTipCalc}
              tipMode={tipMode}
              setTipMode={setTipMode}
              tipPreset={tipPreset}
              setTipPreset={setTipPreset}
              tipAmountInput={tipAmountInput}
              setTipAmountInput={setTipAmountInput}
              customTipPercentInput={customTipPercentInput}
              setCustomTipPercentInput={setCustomTipPercentInput}
              setActiveTab={setActiveTab}
            />
          )}
          {activeTab === 2 && (
            <People
              people={people}
              setPeople={setPeople}
              emojis={emojis}
              setEmojis={setEmojis}
              payerIdx={payerIdx}
              setPayerIdx={setPayerIdx}
              setActiveTab={setActiveTab}
              isSupabaseConfigured={isSupabaseConfigured}
              sharedJoinCode={sharedSplit?.join_code}
              sharedJoinUrl={sharedJoinUrl}
              onStartLiveShare={() => {
                setSharedSplitError("");
                setSharedSplitModal("create");
              }}
              onCopyLiveShare={() => navigator.clipboard.writeText(sharedJoinUrl)}
            />
          )}
          {activeTab === 3 && (
            <Assign
              people={people}
              emojis={emojis}
              items={items}
              assignments={assignments}
              setAssignments={setAssignments}
              setActiveTab={setActiveTab}
            />
          )}
          {activeTab === 4 && (
            <Summary
              people={people}
              emojis={emojis}
              items={items}
              assignments={assignments}
              taxRate={taxRateNum}
              tip={tipNum}
              tipCalc={tipCalc}
              tipMode={tipMode}
              setActiveTab={setActiveTab}
              taxMode={taxMode}
              taxAmount={taxAmount}
              fees={fees}
              tipAmountInput={tipAmountInput}
              customTipPercentInput={customTipPercentInput}
              venmoHandle={venmoHandle}
              payerIdx={payerIdx}
              setPayerIdx={setPayerIdx}
              setVenmoHandle={setVenmoHandle}
              zelleContact={zelleContact}
              setZelleContact={setZelleContact}
              isSupabaseConfigured={isSupabaseConfigured}
              sharedJoinUrl={sharedJoinUrl}
              summaryShareUrl={summaryShareUrl}
              onCreateLiveShare={() => createLiveSplit({ rethrow: true })}
            />
          )}
        </Card>
      </div>
      <Footer />
      <Modal
        open={Boolean(sharedSplitModal)}
        onClose={closeSharedSplitModal}
      >
        <div style={{ padding: "1.5em" }}>
          <h3 style={{ marginTop: 0 }}>
            {isJoinModal ? "Join a shared split" : "Share this split live"}
          </h3>
          <p className="description">
            {isJoinModal
              ? "Enter your name, then choose the items you ordered. Everyone sees updates instantly."
              : "Create a code to let friends choose the items they ordered together."}
          </p>
          {isJoinModal && (
            <>
              <InputField
                label="Join code"
                name="joinCode"
                value={sharedSplitJoinCode}
                onChange={(event) =>
                  setSharedSplitJoinCode(
                    event.target.value.toUpperCase().replace(/\s/g, "")
                  )
                }
                placeholder="ABC123"
                maxLength={6}
              />
              <InputField
                label="Your name"
                name="participantName"
                value={sharedSplitName}
                onChange={(event) => setSharedSplitName(event.target.value)}
                placeholder="e.g. Garfield"
                onEnter={() =>
                  sharedSplitValid &&
                  joinLiveSplit(sharedSplitJoinCode, sharedSplitName)
                }
              />
            </>
          )}
          {sharedSplitError && (
            <p role="alert" style={{ color: "var(--error, #b42318)" }}>
              {sharedSplitError}
            </p>
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "0.75em",
              marginTop: "1.5em",
            }}
          >
            <Button
              label="Cancel"
              className="tertiary"
              onClick={closeSharedSplitModal}
              disabled={sharedSplitBusy}
            />
            <Button
              label={
                sharedSplitBusy
                  ? "Working..."
                  : isJoinModal
                    ? "Join Split"
                    : "Create Code"
              }
              onClick={() =>
                isJoinModal
                  ? joinLiveSplit(sharedSplitJoinCode, sharedSplitName)
                  : createLiveSplit()
              }
              disabled={sharedSplitBusy || !sharedSplitValid}
            />
          </div>
        </div>
      </Modal>
      <Analytics />
    </main>
  );
}

export default App;
