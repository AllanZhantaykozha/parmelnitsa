export type Room = {
  id: string; name: string; desc: string; price: number; max: number;
  amenities: string[]; photos: string[]; tone: "wood" | "water"; active: boolean;
};
export type Extra = { id: string; name: string; note: string; price: number; active: boolean };
export type Review = { name: string; rating: number; text: string };
export type Feature = { title: string; text: string };

export type Site = {
  brand: {
    name: string; city: string; address: string; phone: string; whatsapp: string; instagram: string;
    hours: string; rating: number; ratingCount: number; mapQuery: string;
  };
  hero: { title: string; subtitle: string };
  about: { title: string; text: string; features: Feature[] };
  rooms: Room[];
  extras: Extra[];
  reviews: Review[];
  booking: { daysAhead: number; durations: number[]; whatsappOnSubmit: boolean };
};

export type Status = "new" | "confirmed" | "done" | "cancelled" | "blocked";

export type Booking = {
  id: string; room: string; date: string; start: number; dur: number; guests: number;
  extras: string[]; total: number; name: string; phone: string; comment: string;
  status: Status; source: string; created_at?: string;
};
export type BookingInput = Omit<Booking, "id" | "created_at">;
export type Busy = Pick<Booking, "room" | "date" | "start" | "dur">;
