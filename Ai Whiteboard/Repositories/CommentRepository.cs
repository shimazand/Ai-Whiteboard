public class CommentRepository(Database db)
{
    public Task<List<Dictionary<string, object?>>> List(string board) =>
        db.Query("select id,object_id,user_id,user_name,body,parent_id,resolved,created_at from board_comments where board_id=$1 order by created_at", board);

    public Task<List<Dictionary<string, object?>>> Members(string board) =>
        db.Query("select handle,role from board_members where board_id=$1 order by handle", board);

    // One SQL statement is one atomic transaction, including reply and mention delivery.
    public async Task<object?> Insert(string board, string user, CommentRequest request, string[] handles)
    {
        var rows = await db.Query("""
            with parent as (
              select user_id from board_comments where board_id=$1 and object_id=$2 and id=$3::uuid
              and parent_id is null and not resolved for update
            ), mentions as (
              select user_id from board_members where board_id=$1 and handle=any($4)
            ), added as (
              insert into board_comments(id,board_id,object_id,parent_id,user_id,user_name,body)
              select gen_random_uuid(),$1,$2,$3,$5,handle,$6 from board_members
              where board_id=$1 and user_id=$5 and ($3 is null or exists(select from parent))
              and (select count(*) from mentions)=cardinality($4)
              returning id
            ), delivery as (
              insert into comment_notifications(board_id,user_id,comment_id)
              select $1,user_id,id from added cross join
                (select * from parent union select * from mentions) recipients where user_id<>$5
            ) select id from added
            """, board, request.object_id, (object?)request.parent_id ?? DBNull.Value, handles, user, request.body.Trim());
        return rows.FirstOrDefault();
    }

    public async Task<object?> Toggle(string board, Guid id) =>
        (await db.Query("update board_comments set resolved=not resolved where board_id=$1 and id=$2 and parent_id is null returning resolved", board, id)).FirstOrDefault();
}
