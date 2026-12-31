export const regions = ["upper_chest", "mid_chest", "lower_chest", "front_delts", "side_delts", "rear_delts", "biceps", "triceps", "forearms", "abs", "obliques", "quads", "adductors", "calves", "traps", "rhomboids", "lats", "lower_back", "glutes", "hamstrings"] as const;
export type Region = (typeof regions)[number];
export type MuscleGroup = "chest" | Exclude<Region, "upper_chest" | "mid_chest" | "lower_chest">;

export const groupOf = (region: Region): MuscleGroup => region === "upper_chest" || region === "mid_chest" || region === "lower_chest" ? "chest" : region;
export const regionsOf = (group: MuscleGroup): Region[] => group === "chest" ? ["upper_chest", "mid_chest", "lower_chest"] : [group];
