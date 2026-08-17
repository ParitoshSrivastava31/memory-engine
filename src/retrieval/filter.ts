export class MetadataFilter {
  /**
   * Matches an arbitrary object's metadata against structured query criteria.
   * Supports $eq, $neq, $in, $nin, $contains, $all, $gt, $gte, $lt, $lte
   */
  static matches(metadata: Record<string, any>, filter?: Record<string, any>): boolean {
    if (!filter || Object.keys(filter).length === 0) {
      return true;
    }

    for (const [key, expected] of Object.entries(filter)) {
      const actual = metadata?.[key];

      if (expected !== null && typeof expected === 'object' && !Array.isArray(expected)) {
        // Evaluate operators
        for (const [op, val] of Object.entries(expected)) {
          const typedVal = val as any;
          switch (op) {
            case '$eq':
              if (actual !== typedVal) return false;
              break;
            case '$neq':
              if (actual === typedVal) return false;
              break;
            case '$in':
              if (!Array.isArray(typedVal) || !typedVal.includes(actual)) return false;
              break;
            case '$nin':
              if (Array.isArray(typedVal) && typedVal.includes(actual)) return false;
              break;
            case '$gt':
              if (!(actual > typedVal)) return false;
              break;
            case '$gte':
              if (!(actual >= typedVal)) return false;
              break;
            case '$lt':
              if (!(actual < typedVal)) return false;
              break;
            case '$lte':
              if (!(actual <= typedVal)) return false;
              break;
            case '$contains':
              if (Array.isArray(actual)) {
                if (!actual.includes(typedVal)) return false;
              } else if (typeof actual === 'string') {
                if (!actual.includes(String(typedVal))) return false;
              } else {
                return false;
              }
              break;
            case '$all':
              if (!Array.isArray(actual) || !Array.isArray(typedVal)) return false;
              if (!typedVal.every((v: any) => actual.includes(v))) return false;
              break;
            default:
              return false;
          }
        }
      } else if (Array.isArray(actual)) {
        // If actual is an array and expected is a primitive, check membership
        if (!actual.includes(expected)) return false;
      } else {
        if (actual !== expected) return false;
      }
    }

    return true;
  }
}
