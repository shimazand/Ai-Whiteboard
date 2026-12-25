using System.ComponentModel.DataAnnotations;

public record CommentRequest([Required] string object_id, [Required, MaxLength(5000)] string body, Guid? parent_id);
public record Credentials([RegularExpression("^[a-z0-9_]{3,32}$")] string Handle, [MinLength(10), MaxLength(256)] string Password);
public record Named([Required, MaxLength(100)] string Name);
public record Invitation([RegularExpression("^(editor|commenter|viewer)$")] string Role);
