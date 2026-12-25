using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Text.Json;

[ApiController, Authorize, Route("api/boards/{boardId}")]
public class CanvasController(IHttpClientFactory clients) : ControllerBase
{
    [HttpGet("objects")]
    public Task<IActionResult> Objects(string boardId) =>
        Forward(boardId, HttpMethod.Get, "objects");

    [HttpPost("objects")]
    public Task<IActionResult> Create(string boardId, JsonElement body) =>
        Forward(boardId, HttpMethod.Post, "objects", body);

    [HttpPatch("objects/{id}")]
    public Task<IActionResult> Patch(string boardId, string id, JsonElement body) =>
        Forward(boardId, HttpMethod.Patch, $"objects/{Uri.EscapeDataString(id)}", body);

    [HttpGet("versions")]
    public Task<IActionResult> Versions(string boardId) =>
        Forward(boardId, HttpMethod.Get, "versions");

    [HttpPost("versions")]
    public Task<IActionResult> Save(string boardId, JsonElement body) =>
        Forward(boardId, HttpMethod.Post, "versions", body);

    [HttpPost("versions/{versionId:long}/restore")]
    public Task<IActionResult> Restore(string boardId, long versionId) =>
        Forward(boardId, HttpMethod.Post, $"versions/{versionId}/restore");

    private async Task<IActionResult> Forward(string boardId, HttpMethod method, string path, JsonElement? body = null)
    {
        if (!BoardAccess.CanAccess(User, boardId, method != HttpMethod.Get))
            return Forbid();

        using var client = clients.CreateClient("SyncServer");
        using var request = new HttpRequestMessage(method, $"/internal/boards/{Uri.EscapeDataString(boardId)}/{path}");
        if (body.HasValue) request.Content = JsonContent.Create(body.Value);
        using var response = await client.SendAsync(request, HttpContext.RequestAborted);
        return new ContentResult
        {
            StatusCode = (int)response.StatusCode,
            ContentType = "application/json",
            Content = await response.Content.ReadAsStringAsync()
        };
    }
}
