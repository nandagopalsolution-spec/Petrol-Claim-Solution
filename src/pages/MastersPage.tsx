import React, { useMemo, useState } from 'react';
import {
  Car,
  MapPin,
  Route,
  Plus,
  Pencil,
  History,
  GitMerge,
  Upload,
  Search,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { VehicleType } from '../types';
import { formatDateDDMMYYYY, formatINR, formatKm } from '../utils/calculations';

type MasterTab = 'vehicles' | 'locations' | 'routes';

export const MastersPage: React.FC = () => {
  const {
    vehicles,
    locations,
    routeDistances,
    settings,
    addVehicle,
    updateVehicle,
    toggleVehicleActive,
    addLocation,
    updateLocation,
    toggleLocationActive,
    mergeLocations,
    bulkImportLocations,
    upsertRouteDistance,
    deleteRouteDistance,
    addToast,
  } = useApp();

  const [tab, setTab] = useState<MasterTab>('vehicles');

  // --- VEHICLES STATE ---
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [regNo, setRegNo] = useState('');
  const [vType, setVType] = useState<VehicleType>('Car');
  const [vRate, setVRate] = useState(String(settings.defaultCarRate));
  const [vEffDate, setVEffDate] = useState(new Date().toISOString().slice(0, 10));
  const [vError, setVError] = useState('');
  const [historyVehicleId, setHistoryVehicleId] = useState<string | null>(null);

  // --- LOCATIONS STATE ---
  const [locSearch, setLocSearch] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocAddr, setNewLocAddr] = useState('');
  const [editingLocId, setEditingLocId] = useState<string | null>(null);
  const [editLocName, setEditLocName] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');

  // --- ROUTES STATE ---
  const [routeSearch, setRouteSearch] = useState('');
  const [rtFrom, setRtFrom] = useState('');
  const [rtTo, setRtTo] = useState('');
  const [rtKm, setRtKm] = useState('');

  const handleVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVError('');
    const parsedRate = Number(vRate);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setVError('Rate per km must be greater than 0.');
      return;
    }

    const res = editingVehicleId
      ? await updateVehicle(editingVehicleId, {
          registrationNumber: regNo,
          type: vType,
          ratePerKm: parsedRate,
          effectiveFrom: vEffDate,
        })
      : await addVehicle({
          registrationNumber: regNo,
          type: vType,
          ratePerKm: parsedRate,
          effectiveFrom: vEffDate,
        });

    if (!res.ok) {
      setVError(res.error || 'Could not save vehicle.');
    } else {
      setEditingVehicleId(null);
      setRegNo('');
      setVType('Car');
      setVRate(String(settings.defaultCarRate));
    }
  };

  const startEditVehicle = (id: string) => {
    const v = vehicles.find((x) => x.id === id);
    if (!v) return;
    setEditingVehicleId(v.id);
    setRegNo(v.registrationNumber);
    setVType(v.type);
    setVRate(String(v.ratePerKm));
    setVEffDate(v.effectiveFrom);
    setVError('');
  };

  const filteredLocations = useMemo(() => {
    const q = locSearch.trim().toLowerCase();
    return locations
      .filter((l) => !q || l.name.toLowerCase().includes(q) || (l.address || '').toLowerCase().includes(q))
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name));
  }, [locations, locSearch]);

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    return routeDistances
      .filter(
        (r) =>
          !q ||
          r.fromLocation.toLowerCase().includes(q) ||
          r.toLocation.toLowerCase().includes(q)
      )
      .sort((a, b) => b.usageCount - a.usageCount);
  }, [routeDistances, routeSearch]);

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await addLocation(newLocName, newLocAddr);
    if (res.ok) {
      setNewLocName('');
      setNewLocAddr('');
      addToast({ title: 'Location added', description: res.location?.name, type: 'success' });
    } else {
      addToast({ title: 'Duplicate or invalid location', description: res.error, type: 'error' });
    }
  };

  const handleBulkImport = async () => {
    const { added, skipped } = await bulkImportLocations(bulkText);
    addToast({
      title: `Imported ${added} locations`,
      description: skipped > 0 ? `${skipped} duplicates skipped.` : undefined,
      type: 'success',
    });
    setBulkText('');
    setShowBulkModal(false);
  };

  const handleMerge = async () => {
    const res = await mergeLocations(mergeSourceId, mergeTargetId);
    if (!res.ok) {
      addToast({ title: 'Merge failed', description: res.error, type: 'error' });
    } else {
      setShowMergeModal(false);
      setMergeSourceId('');
      setMergeTargetId('');
    }
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    const km = Number(rtKm);
    if (!rtFrom.trim() || !rtTo.trim() || !Number.isFinite(km) || km <= 0) {
      addToast({ title: 'Enter valid From, To, and Distance (km)', type: 'error' });
      return;
    }
    await upsertRouteDistance(rtFrom, rtTo, km);
    setRtFrom('');
    setRtTo('');
    setRtKm('');
  };

  const historyVehicle = vehicles.find((v) => v.id === historyVehicleId) || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
            MASTER REGISTERS
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Vehicles &amp; Locations
          </h1>
        </div>

        {/* Segmented Tab Control */}
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('vehicles')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'vehicles'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            Vehicles &amp; rates ({vehicles.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('locations')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'locations'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Locations ({locations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('routes')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'routes'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            Route distances ({routeDistances.length})
          </button>
        </div>
      </div>

      {/* TAB 1: VEHICLES & RATES */}
      {tab === 'vehicles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add / Edit Vehicle Form */}
          <form
            onSubmit={handleVehicleSubmit}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingVehicleId ? 'Edit vehicle & rate' : 'Add vehicle'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Registration numbers are strictly unique across Cars and Motor Cycles.
              </p>
            </div>

            {vError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                {vError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Registration Number <span className="text-[#E4002B]">*</span>
              </label>
              <input
                type="text"
                required
                value={regNo}
                onChange={(e) => setRegNo(e.target.value.toUpperCase())}
                placeholder="e.g. WB 24AK 8174"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Vehicle Type
              </label>
              <select
                value={vType}
                onChange={(e) => {
                  const next = e.target.value as VehicleType;
                  setVType(next);
                  if (!editingVehicleId) {
                    setVRate(
                      String(next === 'Car' ? settings.defaultCarRate : settings.defaultBikeRate)
                    );
                  }
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              >
                <option value="Car">Car</option>
                <option value="Motor Cycle">Motor Cycle</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Rate / km (₹)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0.5"
                  required
                  value={vRate}
                  onChange={(e) => setVRate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Effective From
                </label>
                <input
                  type="date"
                  required
                  value={vEffDate}
                  onChange={(e) => setVEffDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E4002B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C20024] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {editingVehicleId ? 'Update Vehicle' : 'Add Vehicle'}
              </button>
              {editingVehicleId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingVehicleId(null);
                    setRegNo('');
                    setVError('');
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          {/* Active Vehicles Table */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Active vehicles
              </h2>
              <span className="text-xs text-slate-500">
                Existing claims always retain their historical rate snapshot
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    <th className="px-5 py-3">Registration</th>
                    <th className="px-3 py-3">Type</th>
                    <th className="px-3 py-3 text-right">Rate / km</th>
                    <th className="px-3 py-3">Effective From</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {vehicles.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {v.registrationNumber}
                      </td>
                      <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{v.type}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatINR(v.ratePerKm)}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {formatDateDDMMYYYY(v.effectiveFrom)}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <span
                          className={
                            v.isActive
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {v.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditVehicle(v.id)}
                            className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryVehicleId(v.id)}
                            className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                          >
                            <History className="w-3.5 h-3.5" /> History
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleVehicleActive(v.id)}
                            className="text-xs font-medium text-[#E4002B] hover:underline"
                          >
                            {v.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LOCATIONS MASTER */}
      {tab === 'locations' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <form onSubmit={handleAddLocation} className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  New Site / Building Name
                </label>
                <input
                  type="text"
                  required
                  value={newLocName}
                  onChange={(e) => setNewLocName(e.target.value)}
                  placeholder="e.g. Salt Lake Sector V Tower"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Address / Area (optional)
                </label>
                <input
                  type="text"
                  value={newLocAddr}
                  onChange={(e) => setNewLocAddr(e.target.value)}
                  placeholder="Optional locality note"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E4002B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C20024] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Location
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowMergeModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <GitMerge className="w-3.5 h-3.5" />
                Merge duplicates
              </button>
              <button
                type="button"
                onClick={() => setShowBulkModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Upload className="w-3.5 h-3.5" />
                Bulk import
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Master sites &amp; buildings{' '}
                <span className="text-xs font-normal text-slate-500">
                  · {filteredLocations.length} shown (case-insensitive deduplicated)
                </span>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={locSearch}
                  onChange={(e) => setLocSearch(e.target.value)}
                  placeholder="Filter locations..."
                  className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="px-5 py-3">Location Name</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLocations.map((loc) => (
                    <tr key={loc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-2.5 text-slate-900 dark:text-slate-100">
                        {editingLocId === loc.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editLocName}
                              onChange={(e) => setEditLocName(e.target.value)}
                              className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1 text-sm w-72"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await updateLocation(loc.id, editLocName, loc.address);
                                if (res.ok) {
                                  setEditingLocId(null);
                                  addToast({ title: 'Location updated', type: 'success' });
                                } else {
                                  addToast({ title: 'Update failed', description: res.error, type: 'error' });
                                }
                              }}
                              className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingLocId(null)}
                              className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div>
                            <span className="font-medium">{loc.name}</span>
                            {loc.address && (
                              <span className="ml-2 text-xs text-slate-400">· {loc.address}</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        <span
                          className={
                            loc.isActive
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {loc.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap space-x-3 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLocId(loc.id);
                            setEditLocName(loc.name);
                          }}
                          className="font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLocationActive(loc.id)}
                          className="font-medium text-[#E4002B] hover:underline"
                        >
                          {loc.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ROUTE DISTANCE MASTER */}
      {tab === 'routes' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddRoute}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Location A
              </label>
              <input
                type="text"
                list="locations-datalist"
                required
                value={rtFrom}
                onChange={(e) => setRtFrom(e.target.value)}
                placeholder="Origin site"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Location B
              </label>
              <input
                type="text"
                list="locations-datalist"
                required
                value={rtTo}
                onChange={(e) => setRtTo(e.target.value)}
                placeholder="Destination site"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                One-Way Distance (km)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                required
                value={rtKm}
                onChange={(e) => setRtKm(e.target.value)}
                placeholder="e.g. 15"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E4002B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C20024] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Save Route
            </button>
            <datalist id="locations-datalist">
              {locations
                .filter((l) => l.isActive)
                .map((l) => (
                  <option key={l.id} value={l.name} />
                ))}
            </datalist>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Learned bidirectional routes{' '}
                <span className="text-xs font-normal text-slate-500">
                  · Auto-suggested in both directions on new claims
                </span>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={routeSearch}
                  onChange={(e) => setRouteSearch(e.target.value)}
                  placeholder="Search routes..."
                  className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    <th className="px-5 py-3">Location A ↔ Location B</th>
                    <th className="px-3 py-3 text-right">One-Way Km</th>
                    <th className="px-3 py-3 text-right">Round-Trip Km</th>
                    <th className="px-3 py-3 text-right">Trips</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRoutes.map((rt) => (
                    <tr key={rt.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-2.5 text-slate-900 dark:text-slate-100 font-medium">
                        {rt.fromLocation}{' '}
                        <span className="text-slate-400 mx-1">↔</span> {rt.toLocation}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {formatKm(rt.distanceKm)} km
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500">
                        {formatKm(rt.distanceKm * 2)} km
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500">
                        {rt.usageCount}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => deleteRouteDistance(rt.id)}
                          aria-label="Remove route distance"
                          className="p-1.5 rounded text-slate-400 hover:text-[#E4002B]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Vehicle Rate History Modal */}
      {historyVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-md w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E4002B]">
                  Rate History
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 font-mono">
                  {historyVehicle.registrationNumber} · {historyVehicle.type}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryVehicleId(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {historyVehicle.rateHistory.map((h, i) => (
                <div key={i} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
                      {formatINR(h.ratePerKm)} / km
                    </div>
                    <div className="text-slate-500">Updated by {h.updatedBy}</div>
                  </div>
                  <div className="text-right font-mono text-slate-600 dark:text-slate-400">
                    Eff. {formatDateDDMMYYYY(h.effectiveFrom)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bulk Import Locations Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-lg w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Bulk import locations
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Paste one location per line or comma-separated. Case-insensitive duplicates are skipped
              automatically.
            </p>
            <textarea
              rows={6}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'Merlin Acropolis\nSouth City Mall\nRDB Boulevard'}
              className="mt-3 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkImport}
                className="px-4 py-2 rounded-lg bg-[#E4002B] text-xs font-semibold text-white hover:bg-[#C20024]"
              >
                Import Locations
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Merge Duplicate Locations Modal */}
      {showMergeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-md w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Merge duplicate locations
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                All existing claim entries and route distances referencing the duplicate will be
                migrated to the canonical location.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Duplicate Location (to remove)
              </label>
              <select
                value={mergeSourceId}
                onChange={(e) => setMergeSourceId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="">Select duplicate...</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Canonical Target Location (to keep)
              </label>
              <select
                value={mergeTargetId}
                onChange={(e) => setMergeTargetId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="">Select canonical target...</option>
                {locations
                  .filter((l) => l.id !== mergeSourceId)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMergeModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!mergeSourceId || !mergeTargetId}
                onClick={handleMerge}
                className="px-4 py-2 rounded-lg bg-[#E4002B] text-xs font-semibold text-white hover:bg-[#C20024] disabled:opacity-50"
              >
                Merge Locations
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
