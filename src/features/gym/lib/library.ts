import type { Equipment, Exercise, MuscleGroup } from "@/lib/types";

/** Built-in exercise reference (not user data). Ids are stable text keys stored in sets and plans. */
export interface LibraryExercise {
  id: string;
  name: { vi: string; en: string };
  muscle: MuscleGroup;
  secondary: MuscleGroup[];
  equipment: Equipment;
  steps: { vi: string[]; en: string[] };
}

const ex = (
  id: string,
  vi: string,
  en: string,
  muscle: MuscleGroup,
  secondary: MuscleGroup[],
  equipment: Equipment,
  stepsVi: string[],
  stepsEn: string[],
): LibraryExercise => ({ id, name: { vi, en }, muscle, secondary, equipment, steps: { vi: stepsVi, en: stepsEn } });

export const LIBRARY: LibraryExercise[] = [
  // chest
  ex("bench-press", "Đẩy ngực thanh đòn", "Barbell bench press", "chest", ["triceps", "shoulders"], "barbell",
    ["Nằm trên ghế, mắt ngay dưới thanh, bàn chân bám sàn.", "Hạ thanh chạm giữa ngực, khuỷu tay khoảng 45° so với thân.", "Đẩy thẳng lên, giữ bả vai ép xuống ghế."],
    ["Lie on the bench with eyes under the bar, feet planted.", "Lower the bar to mid-chest, elbows about 45° from the torso.", "Press straight up, keeping shoulder blades pinned to the bench."]),
  ex("incline-db-press", "Đẩy ngực dốc lên tạ đơn", "Incline dumbbell press", "chest", ["shoulders", "triceps"], "dumbbell",
    ["Đặt ghế dốc 30–45°.", "Hạ tạ ngang ngực trên, cổ tay thẳng.", "Đẩy lên và hơi chụm tạ ở đỉnh."],
    ["Set the bench to 30–45°.", "Lower the dumbbells beside the upper chest, wrists straight.", "Press up, bringing the dumbbells slightly together at the top."]),
  ex("db-fly", "Ép ngực tạ đơn", "Dumbbell fly", "chest", ["shoulders"], "dumbbell",
    ["Nằm ghế phẳng, tay hơi cong cố định.", "Mở rộng tay đến khi ngực căng nhẹ.", "Khép tay theo đường vòng cung về giữa."],
    ["Lie flat with a fixed slight bend in the elbows.", "Open the arms until the chest feels a light stretch.", "Bring the weights back together in an arc."]),
  ex("push-up", "Hít đất", "Push-up", "chest", ["triceps", "shoulders", "abs"], "bodyweight",
    ["Tay rộng hơn vai, thân thẳng từ đầu đến gót.", "Hạ ngực gần sàn.", "Đẩy lên, không võng lưng."],
    ["Hands slightly wider than shoulders, body straight head to heels.", "Lower the chest close to the floor.", "Push back up without sagging the hips."]),
  ex("cable-crossover", "Ép ngực cáp", "Cable crossover", "chest", ["shoulders"], "cable",
    ["Đứng giữa hai ròng rọc, bước lên một bước.", "Kéo tay chéo xuống trước bụng.", "Trả về chậm, giữ căng cơ."],
    ["Stand between two pulleys, one step forward.", "Pull the handles down and across in front of the hips.", "Return slowly under control."]),
  ex("dips", "Xà kép", "Dips", "chest", ["triceps", "shoulders"], "bodyweight",
    ["Chống thẳng tay trên xà, người hơi đổ về trước.", "Hạ đến khi vai ngang khuỷu.", "Đẩy lên đến khi tay thẳng."],
    ["Support yourself on the bars, leaning slightly forward.", "Lower until shoulders are level with elbows.", "Press up until the arms are straight."]),
  // back
  ex("deadlift", "Deadlift", "Deadlift", "back", ["hamstrings", "glutes", "forearms"], "barbell",
    ["Thanh sát ống quyển, lưng thẳng, ngực mở.", "Đẩy chân xuống sàn, giữ thanh sát người.", "Đứng thẳng, siết mông; hạ xuống theo đường cũ."],
    ["Bar over mid-foot, flat back, chest up.", "Push the floor away, keeping the bar close.", "Stand tall and squeeze the glutes; lower along the same path."]),
  ex("pull-up", "Kéo xà đơn", "Pull-up", "back", ["biceps", "forearms"], "bodyweight",
    ["Nắm xà rộng hơn vai, tay thẳng.", "Kéo ngực lên gần xà, ép bả vai xuống.", "Hạ chậm đến khi tay thẳng."],
    ["Grip the bar wider than shoulders, arms straight.", "Pull the chest toward the bar, driving the elbows down.", "Lower slowly to a full hang."]),
  ex("lat-pulldown", "Kéo xô", "Lat pulldown", "back", ["biceps"], "cable",
    ["Ngồi, kẹp đùi dưới đệm, nắm thanh rộng.", "Kéo thanh về ngực trên, ngực hướng lên.", "Trả lên chậm, duỗi hết tay."],
    ["Sit with thighs under the pad, wide grip.", "Pull the bar to the upper chest, chest up.", "Let it rise slowly to full extension."]),
  ex("barbell-row", "Chèo thanh đòn", "Barbell row", "back", ["biceps", "forearms"], "barbell",
    ["Gập hông khoảng 45°, lưng thẳng.", "Kéo thanh về bụng dưới, khuỷu sát thân.", "Hạ có kiểm soát."],
    ["Hinge to about 45°, back flat.", "Row the bar to the lower stomach, elbows close.", "Lower under control."]),
  ex("db-row", "Chèo tạ đơn một tay", "One-arm dumbbell row", "back", ["biceps"], "dumbbell",
    ["Một tay và gối chống ghế, lưng song song sàn.", "Kéo tạ về hông.", "Hạ đến khi tay duỗi."],
    ["One hand and knee on the bench, back parallel to the floor.", "Pull the dumbbell toward the hip.", "Lower to a full stretch."]),
  ex("seated-cable-row", "Kéo cáp ngồi", "Seated cable row", "back", ["biceps"], "cable",
    ["Ngồi thẳng, gối hơi cong.", "Kéo tay cầm về bụng, ép bả vai.", "Duỗi tay về trước, giữ lưng thẳng."],
    ["Sit tall with knees slightly bent.", "Pull the handle to the stomach, squeezing the shoulder blades.", "Reach forward again with a straight back."]),
  // shoulders
  ex("overhead-press", "Đẩy vai thanh đòn", "Overhead press", "shoulders", ["triceps", "abs"], "barbell",
    ["Đứng, thanh ở ngực trên, siết bụng và mông.", "Đẩy thanh thẳng qua đầu.", "Hạ về ngực trên."],
    ["Stand with the bar at the upper chest, brace abs and glutes.", "Press the bar straight overhead.", "Lower back to the upper chest."]),
  ex("db-shoulder-press", "Đẩy vai tạ đơn", "Dumbbell shoulder press", "shoulders", ["triceps"], "dumbbell",
    ["Ngồi lưng tựa, tạ ngang tai.", "Đẩy lên đến gần thẳng tay.", "Hạ chậm về ngang tai."],
    ["Sit with back support, dumbbells at ear level.", "Press up to nearly straight arms.", "Lower slowly to ear level."]),
  ex("lateral-raise", "Nâng tạ ngang", "Lateral raise", "shoulders", [], "dumbbell",
    ["Đứng, tạ hai bên, khuỷu hơi cong.", "Nâng tạ sang ngang đến ngang vai.", "Hạ chậm."],
    ["Stand with dumbbells at your sides, elbows slightly bent.", "Raise out to shoulder height.", "Lower slowly."]),
  ex("face-pull", "Kéo dây về mặt", "Face pull", "shoulders", ["back"], "cable",
    ["Đặt ròng rọc ngang mặt, dùng dây thừng.", "Kéo về mặt, tách hai tay, khuỷu cao.", "Trả về chậm."],
    ["Set the pulley at face height with a rope.", "Pull toward the face, splitting the rope, elbows high.", "Return slowly."]),
  // arms
  ex("barbell-curl", "Cuốn tay thanh đòn", "Barbell curl", "biceps", ["forearms"], "barbell",
    ["Đứng thẳng, khuỷu sát thân.", "Cuốn thanh lên ngang vai.", "Hạ chậm, không đung đưa người."],
    ["Stand tall with elbows by your sides.", "Curl the bar to shoulder height.", "Lower slowly without swinging."]),
  ex("db-curl", "Cuốn tay tạ đơn", "Dumbbell curl", "biceps", ["forearms"], "dumbbell",
    ["Tạ hai bên, lòng bàn tay hướng trước.", "Cuốn lên, xoay nhẹ cổ tay.", "Hạ hết tầm."],
    ["Dumbbells at your sides, palms forward.", "Curl up, turning the wrists slightly.", "Lower all the way."]),
  ex("hammer-curl", "Cuốn búa", "Hammer curl", "biceps", ["forearms"], "dumbbell",
    ["Lòng bàn tay hướng vào nhau.", "Cuốn tạ lên vai.", "Hạ chậm."],
    ["Palms facing each other.", "Curl the dumbbells to the shoulders.", "Lower slowly."]),
  ex("triceps-pushdown", "Đẩy cáp tay sau", "Triceps pushdown", "triceps", [], "cable",
    ["Đứng sát ròng rọc, khuỷu sát thân.", "Đẩy xuống đến khi tay thẳng.", "Trả lên đến khoảng 90°."],
    ["Stand close to the pulley, elbows pinned to the sides.", "Push down to straight arms.", "Return to about 90°."]),
  ex("skull-crusher", "Đẩy tay sau nằm", "Skull crusher", "triceps", [], "barbell",
    ["Nằm ghế, tay thẳng giữ thanh trên ngực.", "Gập khuỷu, hạ thanh về gần trán.", "Duỗi tay lên."],
    ["Lie on a bench holding the bar over the chest.", "Bend the elbows to lower the bar toward the forehead.", "Extend back up."]),
  ex("overhead-triceps", "Duỗi tay sau qua đầu", "Overhead triceps extension", "triceps", [], "dumbbell",
    ["Cầm một tạ bằng hai tay qua đầu.", "Hạ tạ ra sau đầu.", "Duỗi tay lên, khuỷu hướng trước."],
    ["Hold one dumbbell overhead with both hands.", "Lower it behind the head.", "Extend up with elbows pointing forward."]),
  ex("wrist-curl", "Cuốn cổ tay", "Wrist curl", "forearms", [], "dumbbell",
    ["Cẳng tay tựa đùi, lòng bàn tay ngửa.", "Cuốn cổ tay lên.", "Hạ chậm."],
    ["Forearms on the thighs, palms up.", "Curl the wrists up.", "Lower slowly."]),
  // legs
  ex("back-squat", "Squat thanh đòn", "Back squat", "quads", ["glutes", "hamstrings", "abs"], "barbell",
    ["Thanh trên vai sau, chân rộng bằng vai.", "Ngồi xuống đến khi đùi song song sàn, gối theo mũi chân.", "Đứng lên, giữ ngực mở."],
    ["Bar on the upper back, feet shoulder-width.", "Sit down until thighs are parallel, knees tracking the toes.", "Stand up with the chest up."]),
  ex("goblet-squat", "Squat ôm tạ", "Goblet squat", "quads", ["glutes"], "dumbbell",
    ["Ôm tạ trước ngực.", "Ngồi sâu, khuỷu giữa hai gối.", "Đứng lên."],
    ["Hold a dumbbell at the chest.", "Squat deep with elbows between the knees.", "Stand back up."]),
  ex("leg-press", "Đạp đùi máy", "Leg press", "quads", ["glutes", "hamstrings"], "machine",
    ["Chân rộng bằng vai trên bàn đạp.", "Hạ đến khi gối khoảng 90°.", "Đạp lên, không khóa gối."],
    ["Feet shoulder-width on the platform.", "Lower until the knees reach about 90°.", "Press up without locking the knees."]),
  ex("lunge", "Chùng chân", "Walking lunge", "quads", ["glutes", "hamstrings"], "dumbbell",
    ["Bước dài về trước.", "Hạ gối sau gần chạm sàn.", "Đẩy lên và bước tiếp chân kia."],
    ["Take a long step forward.", "Lower the back knee toward the floor.", "Drive up and step through with the other leg."]),
  ex("leg-extension", "Duỗi đùi máy", "Leg extension", "quads", [], "machine",
    ["Ngồi, đệm ở trên cổ chân.", "Duỗi thẳng chân.", "Hạ chậm."],
    ["Sit with the pad above the ankles.", "Extend the legs straight.", "Lower slowly."]),
  ex("romanian-deadlift", "Romanian deadlift", "Romanian deadlift", "hamstrings", ["glutes", "back"], "barbell",
    ["Đứng, gối hơi cong, lưng thẳng.", "Đẩy hông ra sau, hạ thanh dọc đùi đến khi đùi sau căng.", "Đẩy hông về trước để đứng lên."],
    ["Stand with soft knees and a flat back.", "Push the hips back, sliding the bar down the thighs until the hamstrings stretch.", "Drive the hips forward to stand."]),
  ex("leg-curl", "Cuốn đùi sau máy", "Leg curl", "hamstrings", ["calves"], "machine",
    ["Nằm sấp, đệm sau cổ chân.", "Cuốn gót về mông.", "Hạ chậm."],
    ["Lie face down with the pad behind the ankles.", "Curl the heels toward the glutes.", "Lower slowly."]),
  ex("hip-thrust", "Đẩy hông", "Hip thrust", "glutes", ["hamstrings"], "barbell",
    ["Lưng trên tựa ghế, thanh trên hông.", "Đẩy hông lên đến khi thân thẳng.", "Siết mông, hạ chậm."],
    ["Upper back on a bench, bar across the hips.", "Drive the hips up until the torso is level.", "Squeeze the glutes, lower slowly."]),
  ex("calf-raise", "Nhón bắp chân", "Standing calf raise", "calves", [], "machine",
    ["Mũi chân trên bậc, gót thả xuống.", "Nhón cao hết mức.", "Hạ chậm, căng bắp chân."],
    ["Balls of the feet on a step, heels down.", "Rise as high as possible.", "Lower slowly into a stretch."]),
  // core
  ex("plank", "Plank", "Plank", "abs", ["shoulders"], "bodyweight",
    ["Chống cẳng tay, thân thẳng.", "Siết bụng và mông.", "Giữ, ghi số giây vào ô rep."],
    ["Rest on the forearms, body straight.", "Brace the abs and glutes.", "Hold; log seconds in the reps field."]),
  ex("hanging-leg-raise", "Treo nâng chân", "Hanging leg raise", "abs", ["forearms"], "bodyweight",
    ["Treo trên xà, tay thẳng.", "Nâng chân lên ngang hông hoặc cao hơn.", "Hạ chậm, không đung đưa."],
    ["Hang from the bar with straight arms.", "Raise the legs to hip height or higher.", "Lower slowly without swinging."]),
  ex("cable-crunch", "Gập bụng cáp", "Cable crunch", "abs", [], "cable",
    ["Quỳ trước ròng rọc, dây thừng sau đầu.", "Gập thân, đưa khuỷu về gối.", "Trở về chậm."],
    ["Kneel facing the pulley, rope behind the head.", "Crunch down, bringing elbows to knees.", "Return slowly."]),
  ex("kb-swing", "Vung tạ ấm", "Kettlebell swing", "glutes", ["hamstrings", "back", "abs"], "kettlebell",
    ["Gập hông, đưa tạ ra sau giữa hai chân.", "Bật hông về trước để tạ bay lên ngang ngực.", "Để tạ rơi về và lặp lại."],
    ["Hinge and hike the bell back between the legs.", "Snap the hips forward to float it to chest height.", "Let it swing back and repeat."]),
  // cardio
  ex("treadmill", "Chạy máy", "Treadmill run", "cardio", ["quads", "calves"], "machine",
    ["Khởi động 5 phút đi bộ nhanh.", "Chạy ở tốc độ nói chuyện được.", "Ghi số phút vào ô rep, tốc độ km/h vào ô kg."],
    ["Warm up with 5 minutes of brisk walking.", "Run at a conversational pace.", "Log minutes as reps and speed (km/h) as weight."]),
  ex("rowing-machine", "Chèo thuyền máy", "Rowing machine", "cardio", ["back", "quads"], "machine",
    ["Đạp chân trước, rồi ngả người, cuối cùng kéo tay.", "Trả về theo thứ tự ngược lại.", "Ghi số phút vào ô rep."],
    ["Drive with the legs, then lean back, then pull with the arms.", "Return in reverse order.", "Log minutes as reps."]),
];

export const LIB_BY_ID = new Map(LIBRARY.map((e) => [e.id, e]));

export const MUSCLES: MuscleGroup[] = ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "abs", "quads", "hamstrings", "glutes", "calves", "cardio"];
export const EQUIPMENT: Equipment[] = ["barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band", "other"];

/** One shape for built-in and custom exercises. */
export interface ExerciseInfo {
  id: string;
  name: string;
  muscle: MuscleGroup;
  secondary: MuscleGroup[];
  equipment: Equipment;
  steps: string[];
  imageUrl: string | null;
  custom: boolean;
}

export function allExercises(custom: Exercise[], locale: "vi" | "en"): ExerciseInfo[] {
  const builtIn = LIBRARY.map<ExerciseInfo>((e) => ({
    id: e.id,
    name: e.name[locale],
    muscle: e.muscle,
    secondary: e.secondary,
    equipment: e.equipment,
    steps: e.steps[locale],
    imageUrl: null,
    custom: false,
  }));
  const mine = custom
    .filter((c) => !c.deleted_at)
    .map<ExerciseInfo>((c) => ({
      id: c.id,
      name: c.name,
      muscle: c.muscle_group,
      secondary: c.secondary_muscles ?? [],
      equipment: c.equipment,
      steps: (c.instructions ?? "").split("\n").map((x) => x.trim()).filter(Boolean),
      imageUrl: c.image_url,
      custom: true,
    }));
  return [...mine, ...builtIn];
}
