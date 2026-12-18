import { Config } from "@remotion/cli/config";

/**
 * Fail closed when a render would replace an existing output file.
 * A caller must choose a fresh output path or explicitly opt into an
 * overwrite after creating and verifying a backup.
 */
Config.setOverwriteOutput(false);
