import { parentPort, workerData } from "node:worker_threads";
import { inspectLibrary } from "../storage/libraryHealth";
parentPort!.postMessage(inspectLibrary(workerData.root, workerData.deep));
