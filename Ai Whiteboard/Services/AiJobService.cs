using System.Text.Json;

public record AiRequest(string Kind, string? Prompt, string[]? Ids);
public class AiJobService(Database db, IHttpClientFactory clients)
{
    public async Task<object?> Queue(string board, string user, AiRequest request)
    {
        object input;
        if (request.Kind == "diagram")
        {
            if (string.IsNullOrWhiteSpace(request.Prompt) || request.Prompt.Length > 3000) return null;
            input = request.Prompt;
        }
        else if (request.Kind is "cluster" or "summary")
        {
            var data = await clients.CreateClient("SyncServer").GetFromJsonAsync<JsonElement>($"/internal/boards/{board}/objects");
            var notes = data.GetProperty("objects").EnumerateArray()
                .Where(o => request.Kind == "summary" || o.GetProperty("type").GetString() == "sticky" &&
                    request.Ids?.Contains(o.GetProperty("id").GetString()) == true)
                .Select(o => new { id = o.GetProperty("id"), text = o.GetProperty("text") }).ToArray();
            if (notes.Length == 0) return null;
            input = notes;
        }
        else return null;
        var json = JsonSerializer.Serialize(input);
        if (json.Length > 100000) return null;
        return (await db.Query("insert into ai_jobs(board_id,user_id,kind,input) values($1,$2,$3,$4::jsonb) returning id", board, user, request.Kind, json))[0];
    }

    public async Task<object?> Get(string board, string user, Guid id) =>
        (await db.Query("select status,result from ai_jobs where board_id=$1 and user_id=$2 and id=$3", board, user, id)).FirstOrDefault();
}
