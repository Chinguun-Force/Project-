"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getModeratorTripsAction,
  createTripTemplateAction,
  updateTripMarketplaceAction,
  getCatalogMissionsAction,
  getTripMissionsAction,
  addTripMissionAction,
  removeTripMissionAction,
} from "../actions";
import { Spinner } from "@/components/ui/spinner";
import ImageUploadField from "@/components/admin/ImageUploadField";
import TripItineraryEditor from "@/components/moderator/TripItineraryEditor";
import { Globe, Map, Plus, Search, X } from "lucide-react";

export default function ModeratorTemplatesPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [itineraryKey, setItineraryKey] = useState(0);
  const [tripMissions, setTripMissions] = useState<any[]>([]);
  const [catalogMissions, setCatalogMissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [price, setPrice] = useState("");
  const [durationDays, setDurationDays] = useState("");
  const [location, setLocation] = useState("");
  const [publishNew, setPublishNew] = useState(true);
  const [marketImage, setMarketImage] = useState("");
  const [marketPrice, setMarketPrice] = useState("");
  const [marketDuration, setMarketDuration] = useState("");
  const [marketLocation, setMarketLocation] = useState("");
  const [isPublished, setIsPublished] = useState(false);
  const [missionSearch, setMissionSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadTrips = async () => {
    const data = await getModeratorTripsAction();
    setTrips(data);
  };

  const loadTripMissions = async (tripId: string) => {
    const linked = await getTripMissionsAction(tripId);
    setTripMissions(linked);
  };

  useEffect(() => {
    (async () => {
      try {
        const [tripData, missionCatalog] = await Promise.all([
          getModeratorTripsAction(),
          getCatalogMissionsAction(),
        ]);
        setTrips(tripData);
        setCatalogMissions(missionCatalog);
      } catch (e: any) {
        toast.error(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedTripId) {
      setTripMissions([]);
      return;
    }
    const trip = trips.find((t) => t.id === selectedTripId);
    if (trip) {
      setMarketImage(trip.image_url ?? "");
      setMarketPrice(trip.price != null ? String(trip.price) : "");
      setMarketDuration(trip.duration_days != null ? String(trip.duration_days) : "");
      setMarketLocation(trip.location ?? "");
      setIsPublished(!!trip.is_published);
    }
    (async () => {
      try {
        setTripMissions(await getTripMissionsAction(selectedTripId));
      } catch (e: any) {
        toast.error(e.message);
      }
    })();
  }, [selectedTripId, trips]);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return toast.error("Title is required");
    setSubmitting(true);
    try {
      await createTripTemplateAction({
        title,
        description,
        imageUrl,
        price: price ? parseFloat(price) : undefined,
        durationDays: durationDays ? parseInt(durationDays, 10) : undefined,
        location,
        isPublished: publishNew,
      });
      toast.success("Tour template created");
      setTitle("");
      setDescription("");
      setImageUrl("");
      setPrice("");
      setDurationDays("");
      setLocation("");
      await loadTrips();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleMission = async (missionId: string, isLinked: boolean) => {
    if (!selectedTripId) return;
    setSubmitting(true);
    try {
      if (isLinked) {
        await removeTripMissionAction(selectedTripId, missionId);
        toast.success("Sight removed from template");
      } else {
        await addTripMissionAction(selectedTripId, missionId);
        toast.success("Sight added to template");
      }
      await loadTripMissions(selectedTripId);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveMarketplace = async () => {
    if (!selectedTripId) return;
    setSubmitting(true);
    try {
      await updateTripMarketplaceAction(selectedTripId, {
        imageUrl: marketImage,
        price: marketPrice ? parseFloat(marketPrice) : undefined,
        durationDays: marketDuration ? parseInt(marketDuration, 10) : undefined,
        location: marketLocation,
        isPublished,
      });
      toast.success("Tours page listing updated");
      setItineraryKey((k) => k + 1);
      await loadTrips();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const linkedIds = new Set(tripMissions.map((m) => m.id));
  const missionQuery = missionSearch.trim().toLowerCase();
  const matchingMissions =
    missionQuery.length > 0
      ? catalogMissions
          .filter((m) => !linkedIds.has(m.id))
          .filter((m) => {
            const title = (m.title ?? "").toLowerCase();
            const description = (m.description ?? "").toLowerCase();
            return title.includes(missionQuery) || description.includes(missionQuery);
          })
          .slice(0, 4)
      : [];

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="w-8 h-8 text-nomad-lime" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-1 flex items-center gap-2">
        <Map className="w-6 h-6 text-nomad-lime" />
        Tour templates
      </h1>
      <p className="text-sm text-nomad-muted mb-6">
        Itinerary steps (timeline) + sightseeing missions (geofence XP). Rooms inherit both from the template.
      </p>

      <form
        onSubmit={handleCreateTrip}
        className="rounded-xl border border-nomad-line bg-nomad-surface/40 p-5 mb-8 space-y-3"
      >
        <h2 className="text-sm font-semibold text-white">New template</h2>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Gobi 5-day expedition"
          className="bg-nomad-bg border-nomad-line text-white"
        />
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description (optional)"
          className="bg-nomad-bg border-nomad-line text-white"
        />
        <ImageUploadField
          label="Cover image"
          folder="trips"
          value={imageUrl}
          onChange={setImageUrl}
        />
        <div className="grid grid-cols-3 gap-2">
          <Input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Price ($)"
            type="number"
            className="bg-nomad-bg border-nomad-line text-white"
          />
          <Input
            value={durationDays}
            onChange={(e) => setDurationDays(e.target.value)}
            placeholder="Days"
            type="number"
            className="bg-nomad-bg border-nomad-line text-white"
          />
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location"
            className="bg-nomad-bg border-nomad-line text-white"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-nomad-muted cursor-pointer">
          <input
            type="checkbox"
            checked={publishNew}
            onChange={(e) => setPublishNew(e.target.checked)}
            className="rounded"
          />
          Show on Tours marketplace immediately
        </label>
        <Button
          type="submit"
          disabled={submitting}
          className="bg-nomad-lime text-nomad-bg font-semibold"
        >
          <Plus className="w-4 h-4 mr-1" />
          Create template
        </Button>
      </form>

      <div className="rounded-xl border border-nomad-line bg-nomad-surface/40 p-5 mb-8">
        <label className="text-sm text-nomad-muted block mb-2">Select template to edit</label>
        <select
          value={selectedTripId}
          onChange={(e) => setSelectedTripId(e.target.value)}
          className="w-full h-10 rounded-lg bg-nomad-bg border border-nomad-line text-white px-3 text-sm"
        >
          <option value="">Select tour template…</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </div>

      {selectedTripId && (
        <>
          <section className="rounded-xl border border-nomad-lime/30 bg-nomad-surface/40 p-5 mb-8">
            <h2 className="text-sm font-semibold text-nomad-lime mb-3">
              Tours page card (marketplace)
            </h2>
            <div className="space-y-3">
              <ImageUploadField
                label="Cover image"
                folder="trips"
                value={marketImage}
                onChange={setMarketImage}
              />
              <div className="grid grid-cols-3 gap-2">
                <Input
                  value={marketPrice}
                  onChange={(e) => setMarketPrice(e.target.value)}
                  placeholder="Price ($)"
                  type="number"
                  className="bg-nomad-bg border-nomad-line text-white"
                />
                <Input
                  value={marketDuration}
                  onChange={(e) => setMarketDuration(e.target.value)}
                  placeholder="Duration (days)"
                  type="number"
                  className="bg-nomad-bg border-nomad-line text-white"
                />
                <Input
                  value={marketLocation}
                  onChange={(e) => setMarketLocation(e.target.value)}
                  placeholder="Location"
                  className="bg-nomad-bg border-nomad-line text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                />
                Published on /tours (requires at least one sight for badges)
              </label>
              <Button
                type="button"
                disabled={submitting}
                onClick={handleSaveMarketplace}
                className="bg-nomad-ember text-nomad-bg font-semibold"
              >
                Save marketplace settings
              </Button>
            </div>
          </section>

          <section className="rounded-xl border border-nomad-line bg-nomad-surface/40 p-5 mb-8">
            <h2 className="text-sm font-semibold text-white mb-1 flex items-center gap-2">
              <Globe className="w-4 h-4 text-nomad-sky" />
              Sights / missions (gamification)
            </h2>
            <p className="text-xs text-amber-500/90 mb-4">
              Select places travelers can visit for XP on this tour.
            </p>

            {tripMissions.length > 0 && (
              <ul className="flex flex-wrap gap-2 mb-4">
                {tripMissions.map((m) => (
                  <li
                    key={m.id}
                    className="inline-flex items-center gap-1 rounded-full bg-nomad-sky/20 text-nomad-sky border border-nomad-sky/30 px-2 py-1 text-xs"
                  >
                    {m.title}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleToggleMission(m.id, true)}
                      className="hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-nomad-muted" />
              <Input
                value={missionSearch}
                onChange={(e) => setMissionSearch(e.target.value)}
                placeholder="Mission хайх (гарчиг эсвэл тайлбар)…"
                className="bg-nomad-bg border-nomad-line text-white pl-9"
              />
            </div>

            {missionQuery.length === 0 ? (
              <p className="text-sm text-nomad-muted">
                Хайлт бичээд тохирох mission-уудыг хараарай (хамгийн ихдээ 4).
              </p>
            ) : matchingMissions.length === 0 ? (
              <p className="text-sm text-nomad-muted">
                &quot;{missionSearch.trim()}&quot;-тай таарах mission олдсонгүй.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingMissions.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleToggleMission(m.id, false)}
                    className="text-left rounded-lg p-3 border text-sm transition-all border-nomad-line bg-nomad-bg/60 text-nomad-muted hover:border-nomad-sky hover:text-white"
                  >
                    <span className="font-medium line-clamp-1 text-white">{m.title}</span>
                    {m.description && (
                      <span className="text-xs block mt-1 line-clamp-2">{m.description}</span>
                    )}
                    {(m.xp_reward ?? 0) > 0 && (
                      <span className="text-xs block mt-1 text-nomad-sky">+{m.xp_reward} XP</span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {catalogMissions.length === 0 && (
              <p className="text-sm text-nomad-muted">No missions in catalog. Admin can create missions.</p>
            )}
          </section>

          <section className="rounded-xl border border-nomad-line bg-nomad-surface/40 p-5">
            <h2 className="mb-1 text-sm font-semibold text-white">Day-by-day itinerary</h2>
            <p className="mb-4 text-xs text-nomad-muted">
              The company plan. Each group gets its own copy, which the guide can change on the road
              (weather, road closures).
            </p>
            <TripItineraryEditor tripId={selectedTripId} refreshKey={itineraryKey} />
          </section>
        </>
      )}

      {trips.length === 0 && (
        <p className="text-sm text-nomad-muted text-center">Create a tour template first.</p>
      )}
    </div>
  );
}
