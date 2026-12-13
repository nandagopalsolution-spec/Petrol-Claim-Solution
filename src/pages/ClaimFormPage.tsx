import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Save,
  PlusCircle,
  Copy,
  ArrowLeftRight,
  AlertTriangle,
  AlertCircle,
  Sparkles,
  Map,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LocationAutocomplete } from '../components/LocationAutocomplete';
import {
  calculateEntryTotals,
  formatDateDDMMYYYY,
  formatINR,
  formatKm,
  formatMonthLabel,
  lookupRouteDistance,
  round2,
  validateClaimEntry,
} from '../utils/calculations';
import { fetchGoogleMapsDistanceKm, isMapsDistanceConfigured } from '../services/mapsDistance';

export const ClaimFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const {
    currentUser,
    selectedMonthKey,
    vehicles,
    routeDistances,
    entries,
    settings,
    getOrCreateClaimMonth,
    getEntriesForMonth,
    saveClaimEntry,
    addToast,
  } = useApp();

  const activeVehicles = useMemo(
    () => vehicles.filter((v) => v.isActive),
    [vehicles]
  );

  const editingEntry = useMemo(
    () => (id ? entries.find((e) => e.id === id) || null : null),
    [id, entries]
  );

  const claimMonthKey = editingEntry
    ? editingEntry.claimMonthId.split('_').pop() || selectedMonthKey
    : selectedMonthKey;

  const activeMonth = getOrCreateClaimMonth(claimMonthKey);
  const monthEntries = getEntriesForMonth(claimMonthKey);
  const isMonthLocked = activeMonth.status !== 'Draft' && activeMonth.status !== 'Rejected';

  const canEditRate = Boolean(currentUser?.role === 'Admin' || currentUser?.canEditRate);

  // Default date: today if inside selected claim month, else 1st/last valid date of selected claim month
  const computeDefaultDate = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (today.startsWith(claimMonthKey)) return today;
    return `${claimMonthKey}-01`;
  };

  const defaultVehicle = activeVehicles[0] || vehicles[0];

  const [date, setDate] = useState(editingEntry?.date || computeDefaultDate());
  const [vehicleId, setVehicleId] = useState(editingEntry?.vehicleId || defaultVehicle?.id || '');
  const [ratePerKm, setRatePerKm] = useState<number>(
    editingEntry?.ratePerKm ?? defaultVehicle?.ratePerKm ?? settings.defaultCarRate
  );
  const [fromLocation, setFromLocation] = useState(
    editingEntry?.fromLocation || currentUser?.residence || 'Natural City Birati'
  );
  const [toLocation, setToLocation] = useState(editingEntry?.toLocation || '');
  const [returnFrom, setReturnFrom] = useState(editingEntry?.returnFrom || '');
  const [returnTo, setReturnTo] = useState(editingEntry?.returnTo || '');
  const [odometerFrom, setOdometerFrom] = useState<string>(
    editingEntry?.odometerFrom != null ? String(editingEntry.odometerFrom) : ''
  );
  const [odometerTo, setOdometerTo] = useState<string>(
    editingEntry?.odometerTo != null ? String(editingEntry.odometerTo) : ''
  );
  const [manualKm, setManualKm] = useState<string>(
    editingEntry ? String(editingEntry.netKm) : ''
  );
  const [parking, setParking] = useState<string>(
    editingEntry ? String(editingEntry.parking) : '0'
  );
  const [others, setOthers] = useState<string>(
    editingEntry ? String(editingEntry.others) : '0'
  );
  const [bus, setBus] = useState<string>(editingEntry ? String(editingEntry.bus) : '0');
  const [train, setTrain] = useState<string>(editingEntry ? String(editingEntry.train) : '0');
  const [taxiAuto, setTaxiAuto] = useState<string>(
    editingEntry ? String(editingEntry.taxiAuto) : '0'
  );
  const [remarks, setRemarks] = useState(editingEntry?.remarks || '');
  const [saving, setSaving] = useState(false);
  const [mapsLoading, setMapsLoading] = useState(false);
  const [submittedOnce, setSubmittedOnce] = useState(false);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === vehicleId) || defaultVehicle,
    [vehicles, vehicleId, defaultVehicle]
  );

  // Sync rate when vehicle changes on new entry
  useEffect(() => {
    if (!isEdit && selectedVehicle) {
      setRatePerKm(selectedVehicle.ratePerKm);
    }
  }, [selectedVehicle, isEdit]);

  // Route Distance Master auto-suggestion (bidirectional)
  const routeMasterSuggestion = useMemo(() => {
    const outbound = lookupRouteDistance(fromLocation, toLocation, routeDistances);
    if (outbound == null) return null;
    const hasReturn = Boolean(returnFrom.trim() && returnTo.trim());
    if (!hasReturn) return outbound;
    const ret = lookupRouteDistance(returnFrom, returnTo, routeDistances);
    return round2(outbound + (ret ?? outbound));
  }, [fromLocation, toLocation, returnFrom, returnTo, routeDistances]);

  const parsedOdoFrom = odometerFrom.trim() !== '' ? Number(odometerFrom) : null;
  const parsedOdoTo = odometerTo.trim() !== '' ? Number(odometerTo) : null;
  const usingOdometer =
    parsedOdoFrom !== null &&
    parsedOdoTo !== null &&
    Number.isFinite(parsedOdoFrom) &&
    Number.isFinite(parsedOdoTo) &&
    parsedOdoTo >= parsedOdoFrom;

  const effectiveNetKm = useMemo(() => {
    if (usingOdometer) return round2(parsedOdoTo! - parsedOdoFrom!);
    if (manualKm.trim() !== '' && Number.isFinite(Number(manualKm))) {
      return Math.max(0, round2(Number(manualKm)));
    }
    return 0;
  }, [usingOdometer, parsedOdoFrom, parsedOdoTo, manualKm]);

  const numParking = Math.max(0, Number(parking) || 0);
  const numOthers = Math.max(0, Number(others) || 0);
  const numBus = Math.max(0, Number(bus) || 0);
  const numTrain = Math.max(0, Number(train) || 0);
  const numTaxi = Math.max(0, Number(taxiAuto) || 0);

  const liveTotals = useMemo(
    () =>
      calculateEntryTotals({
        netKm: effectiveNetKm,
        ratePerKm,
        parking: numParking,
        others: numOthers,
        bus: numBus,
        train: numTrain,
        taxiAuto: numTaxi,
      }),
    [effectiveNetKm, ratePerKm, numParking, numOthers, numBus, numTrain, numTaxi]
  );

  const validation = useMemo(
    () =>
      validateClaimEntry({
        date,
        claimMonthKey,
        vehicleId: selectedVehicle?.id || '',
        fromLocation,
        toLocation,
        odometerFrom: parsedOdoFrom,
        odometerTo: parsedOdoTo,
        netKm: effectiveNetKm,
        ratePerKm,
        parking: Number(parking) || 0,
        others: Number(others) || 0,
        bus: Number(bus) || 0,
        train: Number(train) || 0,
        taxiAuto: Number(taxiAuto) || 0,
        existingEntries: monthEntries,
        editingEntryId: editingEntry?.id,
        dailyKmLimit: settings.dailyKmLimit,
        allowBillingCycleOverlapDays: settings.allowBillingCycleOverlapDays,
        isMonthLocked,
      }),
    [
      date,
      claimMonthKey,
      selectedVehicle,
      fromLocation,
      toLocation,
      parsedOdoFrom,
      parsedOdoTo,
      effectiveNetKm,
      ratePerKm,
      parking,
      others,
      bus,
      train,
      taxiAuto,
      monthEntries,
      editingEntry,
      settings,
      isMonthLocked,
    ]
  );

  const handleSave = async (addAnother: boolean) => {
    setSubmittedOnce(true);
    if (validation.errors.length > 0 || !selectedVehicle) {
      addToast({
        title: 'Please fix validation errors',
        description: validation.errors[0],
        type: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      await saveClaimEntry(
        {
          id: editingEntry?.id,
          date,
          entryTime: editingEntry?.entryTime || new Date().toTimeString().slice(0, 8),
          vehicleId: selectedVehicle.id,
          vehicleReg: selectedVehicle.registrationNumber,
          vehicleType: selectedVehicle.type,
          ratePerKm,
          fromLocation,
          toLocation,
          returnFrom,
          returnTo,
          odometerFrom: parsedOdoFrom,
          odometerTo: parsedOdoTo,
          netKm: effectiveNetKm,
          parking: numParking,
          others: numOthers,
          bus: numBus,
          train: numTrain,
          taxiAuto: numTaxi,
          remarks,
        },
        claimMonthKey
      );

      addToast({
        title: isEdit ? 'Claim entry updated' : 'Claim entry saved',
        description: `${formatDateDDMMYYYY(date)} · ${formatKm(effectiveNetKm)} km · ${formatINR(
          liveTotals.totalAmount
        )}`,
        type: 'success',
      });

      if (addAnother) {
        setToLocation('');
        setReturnFrom('');
        setReturnTo('');
        setOdometerFrom(odometerTo || '');
        setOdometerTo('');
        setManualKm('');
        setParking('0');
        setOthers('0');
        setBus('0');
        setTrain('0');
        setTaxiAuto('0');
        setRemarks('');
        setSubmittedOnce(false);
        navigate('/claims/new', { replace: true });
      } else {
        navigate('/claims');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicatePrevious = () => {
    const prev = monthEntries[monthEntries.length - 1];
    if (!prev) {
      addToast({ title: 'No previous entry in this month', type: 'info' });
      return;
    }
    setVehicleId(prev.vehicleId);
    setFromLocation(prev.fromLocation);
    setToLocation(prev.toLocation);
    setReturnFrom(prev.returnFrom || '');
    setReturnTo(prev.returnTo || '');
    setManualKm(String(prev.netKm));
    setParking(String(prev.parking));
    setOthers(String(prev.others));
    setBus(String(prev.bus));
    setTrain(String(prev.train));
    setTaxiAuto(String(prev.taxiAuto));
    setRemarks(prev.remarks || '');
    addToast({
      title: 'Copied previous journey',
      description: `${prev.fromLocation} → ${prev.toLocation}`,
      type: 'info',
    });
  };

  const handleReverseJourney = () => {
    const prevFrom = fromLocation;
    const prevTo = toLocation;
    setFromLocation(prevTo);
    setToLocation(prevFrom);
    if (returnFrom || returnTo) {
      const rf = returnFrom;
      const rt = returnTo;
      setReturnFrom(rt);
      setReturnTo(rf);
    }
    addToast({ title: 'Reversed From / To locations', type: 'info' });
  };

  const handleFillRoundTrip = () => {
    if (!fromLocation || !toLocation) return;
    setReturnFrom(toLocation);
    setReturnTo(fromLocation);
  };

  const handleMapsDistance = async () => {
    if (!fromLocation || !toLocation) return;
    setMapsLoading(true);
    const km = await fetchGoogleMapsDistanceKm(fromLocation, toLocation);
    setMapsLoading(false);
    if (km != null) {
      const total = returnFrom && returnTo ? round2(km * 2) : km;
      setManualKm(String(total));
      addToast({
        title: 'Distance fetched via Google Maps',
        description: `${total} km applied`,
        type: 'success',
      });
    } else {
      addToast({
        title: 'Maps distance unavailable',
        description: 'Enter km manually or rely on Route Distance Master.',
        type: 'warning',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
            TRANSPORT ENTRY · {formatMonthLabel(claimMonthKey).toUpperCase()}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            {isEdit ? 'Edit claim' : 'New claim'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDuplicatePrevious}
            disabled={isMonthLocked}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            Duplicate previous entry
          </button>
          <button
            type="button"
            onClick={handleReverseJourney}
            disabled={isMonthLocked}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Reverse journey
          </button>
        </div>
      </div>

      {/* Main 2-Column Split: Form Left + Live Calculation Preview Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Validation Messages */}
          {submittedOnce && validation.errors.length > 0 && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 space-y-1">
              {validation.errors.map((err, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          {validation.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-1">
              {validation.warnings.map((warn, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{warn}</span>
                </div>
              ))}
            </div>
          )}

          {/* Section 01: Journey Details */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
            <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                01. Journey details
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Match the travel record to your monthly claim
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="claim-date"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Journey Date <span className="text-[#E4002B]">*</span>
                </label>
                <input
                  id="claim-date"
                  type="date"
                  disabled={isMonthLocked}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="claim-vehicle"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Vehicle <span className="text-[#E4002B]">*</span>
                </label>
                <select
                  id="claim-vehicle"
                  disabled={isMonthLocked}
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                >
                  {activeVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} · {v.type}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="claim-rate"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Rate per km (₹)
                </label>
                <input
                  id="claim-rate"
                  type="number"
                  step="0.25"
                  min="0"
                  disabled={!canEditRate || isMonthLocked}
                  value={ratePerKm}
                  onChange={(e) => setRatePerKm(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 disabled:text-slate-500 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
            </div>

            {/* Destination From / To */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <LocationAutocomplete
                id="dest-from"
                label="Destination From"
                value={fromLocation}
                onChange={setFromLocation}
                required
                disabled={isMonthLocked}
              />
              <LocationAutocomplete
                id="dest-to"
                label="Destination To"
                value={toLocation}
                onChange={setToLocation}
                required
                disabled={isMonthLocked}
              />
            </div>

            {/* Return Journey From / To (Optional) */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Return journey (optional)
                </span>
                <button
                  type="button"
                  disabled={isMonthLocked || !fromLocation || !toLocation}
                  onClick={handleFillRoundTrip}
                  className="text-xs font-medium text-[#E4002B] hover:underline disabled:opacity-40"
                >
                  Auto-fill return leg
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <LocationAutocomplete
                  id="ret-from"
                  label="Return From"
                  value={returnFrom}
                  onChange={setReturnFrom}
                  placeholder="Optional return origin..."
                  disabled={isMonthLocked}
                />
                <LocationAutocomplete
                  id="ret-to"
                  label="Return To"
                  value={returnTo}
                  onChange={setReturnTo}
                  placeholder="Optional return destination..."
                  disabled={isMonthLocked}
                />
              </div>
            </div>

            {/* Route Distance Suggestion Bar */}
            {(routeMasterSuggestion !== null || isMapsDistanceConfigured()) && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs">
                {routeMasterSuggestion !== null ? (
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    <Sparkles className="w-4 h-4 text-[#E4002B] shrink-0" />
                    <span>
                      Route Master learned distance:{' '}
                      <strong className="font-mono">{formatKm(routeMasterSuggestion)} km</strong>
                    </span>
                    <button
                      type="button"
                      disabled={isMonthLocked || usingOdometer}
                      onClick={() => setManualKm(String(routeMasterSuggestion))}
                      className="ml-1 font-semibold text-[#E4002B] hover:underline disabled:opacity-40"
                    >
                      Apply
                    </button>
                  </div>
                ) : (
                  <span className="text-slate-500">
                    Route distance will be learned automatically after saving.
                  </span>
                )}

                {isMapsDistanceConfigured() && (
                  <button
                    type="button"
                    disabled={mapsLoading || !fromLocation || !toLocation}
                    onClick={handleMapsDistance}
                    className="inline-flex items-center gap-1.5 font-medium text-sky-700 dark:text-sky-400 hover:underline disabled:opacity-40"
                  >
                    <Map className="w-3.5 h-3.5" />
                    {mapsLoading ? 'Checking Maps...' : 'Fetch Maps Distance'}
                  </button>
                )}
              </div>
            )}

            {/* Odometer & Net Km */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="odo-from"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Odometer From (optional)
                </label>
                <input
                  id="odo-from"
                  type="number"
                  min="0"
                  disabled={isMonthLocked}
                  value={odometerFrom}
                  onChange={(e) => setOdometerFrom(e.target.value)}
                  placeholder="e.g. 42150"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="odo-to"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Odometer To (optional)
                </label>
                <input
                  id="odo-to"
                  type="number"
                  min="0"
                  disabled={isMonthLocked}
                  value={odometerTo}
                  onChange={(e) => setOdometerTo(e.target.value)}
                  placeholder="e.g. 42195"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="net-km"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Net Kilometres {usingOdometer ? '(Auto)' : ''}
                </label>
                <input
                  id="net-km"
                  type="number"
                  step="0.5"
                  min="0"
                  disabled={usingOdometer || isMonthLocked}
                  value={usingOdometer ? String(effectiveNetKm) : manualKm}
                  onChange={(e) => setManualKm(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/60 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
            </div>

            {/* Parking, Others, Remarks */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="claim-parking"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Parking (₹)
                </label>
                <input
                  id="claim-parking"
                  type="number"
                  step="1"
                  min="0"
                  disabled={isMonthLocked}
                  value={parking}
                  onChange={(e) => setParking(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="claim-others"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Other Expenses (₹)
                </label>
                <input
                  id="claim-others"
                  type="number"
                  step="1"
                  min="0"
                  disabled={isMonthLocked}
                  value={others}
                  onChange={(e) => setOthers(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="claim-remarks"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Remarks (Site work / visit purpose)
              </label>
              <input
                id="claim-remarks"
                type="text"
                maxLength={500}
                disabled={isMonthLocked}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Preventive maintenance, AMC audit, spare handover"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              />
            </div>
          </section>

          {/* Section 02: Other Transport Expenses */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
            <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                02. Other transport expenses
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Public transit or hired vehicle expenses rolled into the monthly Summary of Claim
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="claim-bus"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Bus (₹)
                </label>
                <input
                  id="claim-bus"
                  type="number"
                  step="1"
                  min="0"
                  disabled={isMonthLocked}
                  value={bus}
                  onChange={(e) => setBus(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="claim-train"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Train (₹)
                </label>
                <input
                  id="claim-train"
                  type="number"
                  step="1"
                  min="0"
                  disabled={isMonthLocked}
                  value={train}
                  onChange={(e) => setTrain(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="claim-taxi"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Taxi / Auto (₹)
                </label>
                <input
                  id="claim-taxi"
                  type="number"
                  step="1"
                  min="0"
                  disabled={isMonthLocked}
                  value={taxiAuto}
                  onChange={(e) => setTaxiAuto(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Form Action Footer */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={saving || isMonthLocked}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E4002B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#C20024] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Save'}
            </button>

            {!isEdit && (
              <button
                type="button"
                disabled={saving || isMonthLocked}
                onClick={() => handleSave(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D1B2A] dark:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-white dark:text-slate-900 hover:bg-[#16283D] dark:hover:bg-white disabled:opacity-50 transition-colors cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                Save &amp; add another
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/claims')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>

        {/* Sticky Live Calculation Preview Card */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
              Live calculation
            </p>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4">
              Entry reimbursement preview
            </h3>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>
                  Mileage ({formatKm(effectiveNetKm)} km × {formatINR(ratePerKm)})
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatINR(liveTotals.mileageAmount)}
                </span>
              </div>

              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Parking</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatINR(numParking)}
                </span>
              </div>

              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Others</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatINR(numOthers)}
                </span>
              </div>

              {(numBus > 0 || numTrain > 0 || numTaxi > 0) && (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>Bus / Train / Taxi</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatINR(numBus + numTrain + numTaxi)}
                  </span>
                </div>
              )}

              <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 flex items-baseline justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Entry total
                </span>
                <span className="text-2xl font-bold font-mono tabular-nums text-[#E4002B]">
                  {formatINR(liveTotals.totalAmount)}
                </span>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <div>
                Vehicle:{' '}
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {selectedVehicle ? `${selectedVehicle.registrationNumber} (${selectedVehicle.type})` : '—'}
                </span>
              </div>
              <div>
                Rate snapshot:{' '}
                <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                  {formatINR(ratePerKm)}/km
                </span>{' '}
                (preserved permanently on this entry)
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
