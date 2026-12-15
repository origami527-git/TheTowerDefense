const limit = 20;

export async function onRequestGet({request, env}) {
  const course = new URL(request.url).searchParams.get("course") ?? "suiryo";
  const headers = {"Cache-Control":"no-store"};
  if (!["suiryo", "ravine", "volcano"].includes(course)) {
    return Response.json({error:"invalid_course"}, {status:400, headers});
  }

  const key = course === "volcano" ? "$.bestWaveVolcano" : "$.bestWaveRavine";
  try {
    const {results} = await env.DB.prepare(`
      WITH scores AS (
        SELECT users.user_name AS username,
          CASE
            WHEN ? = 'suiryo' THEN save_data.max_wave
            WHEN json_valid(save_data.wave_data) THEN
              CASE WHEN json_type(save_data.wave_data, ?) = 'integer'
                THEN json_extract(save_data.wave_data, ?) ELSE 0 END
            ELSE 0
          END AS wave
        FROM save_data JOIN users ON users.user_id = save_data.user_id
      )
      SELECT username, wave FROM scores WHERE wave > 0
      ORDER BY wave DESC, username COLLATE NOCASE ASC LIMIT ?
    `).bind(course, key, key, limit).all();
    let rank = 0;
    const entries = results.map(({username, wave}, index) => {
      if (index === 0 || wave !== results[index - 1].wave) rank = index + 1;
      return {rank, username, wave};
    });
    return Response.json({entries}, {headers});
  } catch (error) {
    console.error("Leaderboard request failed", error);
    return Response.json({error:"service_unavailable"}, {status:503, headers});
  }
}
