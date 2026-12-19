export type Room = {
  id: string;
  name: string;
  deck: string[];
  host: boolean;
  masked: boolean;
  round: null | {
    id: string;
    title: string;
    ticket_url: string | null;
    status: "voting" | "revealed";
    final_estimate: string | null;
  };
  players: {
    seat: number;
    online: boolean;
    can_host: boolean;
    name: string;
    host: boolean;
    me: boolean;
    voted: boolean;
    value: string | null;
  }[];
};
