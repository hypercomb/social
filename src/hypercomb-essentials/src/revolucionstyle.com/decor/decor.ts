// revolucionstyle.com/decor/decor.ts
//
// MOVED. The artifact contract is version 2 now and lives in the kit:
// ./kit/decor.ts (the artifact, the setting, the registry, conformance) and
// ./kit/scene.ts (what an artifact may ask of the scene that hosts it).
//
// This file only passes the contract on under its old path, so everything
// written against it keeps compiling unchanged. It goes when the files that
// import it are moved. A new file imports ./kit/decor.js by its own path.

export * from './kit/decor.js'
