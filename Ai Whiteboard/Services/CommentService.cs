using System.Text.RegularExpressions;

public class CommentService(CommentRepository repository, IHttpClientFactory clients)
{
    public async Task<object?> Add(string board, string user, CommentRequest request)
    {
        var client = clients.CreateClient("SyncServer");
        using var response = await client.GetAsync($"/internal/boards/{board}/objects/{Uri.EscapeDataString(request.object_id)}");
        if (response.StatusCode == System.Net.HttpStatusCode.NotFound) return null;
        response.EnsureSuccessStatusCode();
        var handles = Regex.Matches(request.body, @"(?<!\w)@([a-zA-Z0-9_]+)")
            .Select(m => m.Groups[1].Value.ToLowerInvariant()).Distinct().ToArray();
        return await repository.Insert(board, user, request, handles);
    }
}
