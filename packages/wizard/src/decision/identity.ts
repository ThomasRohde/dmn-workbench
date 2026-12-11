/**
 * The identity of a built artifact (since 1.19): which model it runs, which version, which decision service, and
 * which engine and builder made it. Every target gives the same block, so that a record of a decision can be
 * traced to the exact model files. No Node: the JavaScript package and the browser read it too.
 */

/** One model file: the SHA-256 is of the text with LF line ends, so a copy with CRLF line ends has the same hash. */
export interface ModelFileIdentity {
  /** The name of the model (`name` of `definitions`). An import of types only may have none. */
  name?: string;
  namespace: string;
  sha256: string;
}

export interface DecisionIdentity {
  model: {
    name: string;
    namespace: string;
    /** The version of the model: `version` of `<name>.service.yaml`. A DMN file has no version of its own. */
    version?: string;
    sha256: string;
    /** Each model that the model imports (and that those import). Left out when there are none. */
    imports?: ModelFileIdentity[];
  };
  /** The decision service that the artifact offers, when one was selected (`--service` or the service file). */
  service?: string;
  /** The version of the decision engine. */
  engine: string;
  /** The version of @trohde/dmn that built the artifact. */
  builtWith: string;
}

/** The identity block from its parts, with the keys always in the same order (the same bytes for the same build). */
export function identityOf(parts: {
  model: { name: string; namespace: string; version?: string; sha256: string };
  imports?: readonly ModelFileIdentity[];
  service?: string;
  engine: string;
  builtWith: string;
}): DecisionIdentity {
  const { model } = parts;
  const imports = (parts.imports ?? []).map((i) => ({ ...(i.name ? { name: i.name } : {}), namespace: i.namespace, sha256: i.sha256 }));
  return {
    model: {
      name: model.name,
      namespace: model.namespace,
      ...(model.version ? { version: model.version } : {}),
      sha256: model.sha256,
      ...(imports.length ? { imports } : {}),
    },
    ...(parts.service ? { service: parts.service } : {}),
    engine: parts.engine,
    builtWith: parts.builtWith,
  };
}
