/**
 * The Copilot SDK is not a dependency of the repository: the Copilot app gives it to an extension at run time.
 * Only the two functions that the canvas host uses are named here, without their types.
 */
declare module '@microsoft/copilot-sdk/extension' {
  export const createCanvas: (definition: any) => any;
  export const joinSession: (options: any) => Promise<any>;
}
/** The name of the SDK in a Copilot app before 1.5. */
declare module '@github/copilot-sdk/extension' {
  export const createCanvas: (definition: any) => any;
  export const joinSession: (options: any) => Promise<any>;
}
