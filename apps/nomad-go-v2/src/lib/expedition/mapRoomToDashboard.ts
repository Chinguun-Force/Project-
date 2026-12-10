/** Maps room + trip + activities into the dashboard itinerary shape, grouped by trip day. */
import { currentDayNumber, mergeDays, type ItineraryDay } from "@/lib/tours/itineraryDay";

export type DashboardJourneyStep = {
  id: string;
  title: string;
  time_slot: string;
  description?: string | null;
  status: string;
  status_note?: string | null;
  xp_reward: number;
};

export type DashboardJourneyDay = {
  id: string;
  day_number: number;
  title: string;
  location: string | null;
  journey_steps: DashboardJourneyStep[];
};

export type ActiveExpeditionView = {
  id: string;
  tripId: string;
  name: string;
  location: string | null;
  room_code: string;
  image_url: string | null;
  /** Day the traveler is on today (1-based). */
  current_day: number;
  journey_days: DashboardJourneyDay[];
};

const DEFAULT_ACTIVITY_XP = 25;

type RoomActivityRow = {
  id: string;
  name: string;
  sequence_order: number;
  status: string;
  day_number?: number | null;
  start_time?: string | null;
  description?: string | null;
  status_note?: string | null;
};

function byTimeThenOrder(a: RoomActivityRow, b: RoomActivityRow) {
  const ta = a.start_time ?? "99:99";
  const tb = b.start_time ?? "99:99";
  return ta === tb ? a.sequence_order - b.sequence_order : ta.localeCompare(tb);
}

export function mapRoomToActiveExpedition(input: {
  room: { id: string; room_code: string; trip_id: string; start_date?: string | null };
  trip: { title: string; location?: string | null; image_url?: string | null } | null;
  days?: ItineraryDay[];
  activities: RoomActivityRow[];
}): ActiveExpeditionView {
  const activities = input.activities.map((a) => ({ ...a, day_number: a.day_number ?? 1 }));
  const days = mergeDays(input.days ?? [], activities);

  return {
    id: input.room.id,
    tripId: input.room.trip_id,
    name: input.trip?.title ?? "Your expedition",
    location: input.trip?.location ?? null,
    room_code: input.room.room_code,
    image_url: input.trip?.image_url ?? null,
    current_day: currentDayNumber(input.room.start_date, days.length, activities),
    journey_days: days.map((d) => ({
      id: `room-${input.room.id}-day-${d.day_number}`,
      day_number: d.day_number,
      title: d.title,
      location: d.location,
      journey_steps: activities
        .filter((a) => a.day_number === d.day_number)
        .sort(byTimeThenOrder)
        .map((act) => ({
          id: act.id,
          title: act.name,
          time_slot: act.start_time ?? "",
          description: act.description ?? null,
          status: act.status,
          status_note: act.status_note ?? null,
          xp_reward: act.status === "in_progress" ? DEFAULT_ACTIVITY_XP : 0,
        })),
    })),
  };
}
