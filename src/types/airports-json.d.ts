declare module "airports-json" {
  export interface AirportJsonRecord {
    ident: string;
    gps_code: string;
    type: string;
    latitude_deg: string;
    longitude_deg: string;
  }

  const value: {
    airports: readonly AirportJsonRecord[];
  };
  export default value;
}
