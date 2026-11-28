/** Pure navigation generation authority. Path recurrence must never reuse a token. */
export class RouteReadiness {
  private path: string;
  generation = 0;
  constructor(path: string) { this.path = path; }
  visit(path: string) { if (path !== this.path) { this.path = path; this.generation++; } return this.generation; }
  current(token: number) { return token === this.generation; }
}
