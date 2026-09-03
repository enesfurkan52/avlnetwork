import type { IControllerDataSource } from "./controller-data-source";
import { VatsimControllerDataSource } from "./vatsim-controller-data-source";

export function createControllerDataSource(): IControllerDataSource {
  return new VatsimControllerDataSource();
}
