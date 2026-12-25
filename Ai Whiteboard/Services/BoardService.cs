public class BoardService(Database db, TokenService tokens)
{
    public async Task<object> Evaluation()
    {
        var board = Guid.NewGuid().ToString();
        string[] roles = ["owner", "editor", "commenter", "viewer"];
        var members = roles.Select(role => new Member(Guid.NewGuid().ToString(), role, role)).ToArray();
        await db.Query("""
            with new_board as (insert into boards(id,name) values($1,'Evaluation') returning id)
            insert into board_members(board_id,user_id,handle,role)
            select id,uid,role,role from new_board cross join unnest($2::text[],$3::text[]) m(uid,role)
            """, board, members.Select(m => m.Id).ToArray(), roles);
        var result = new Dictionary<string, string> { { "board_id", board } };
        foreach (var m in members) result[m.Role + "_token"] = tokens.Issue(m, board);
        return result;
    }

    public async Task<object?> Open(string board, string user)
    {
        var row = (await db.Query("select handle,role from board_members where board_id=$1 and user_id=$2", board, user)).FirstOrDefault();
        if (row == null) return null;
        var member = new Member(user, (string)row["handle"]!, (string)row["role"]!);
        return new { board, token = tokens.Issue(member, board) };
    }

    public async Task<object?> Create(Guid workspace, string user, string name)
    {
        var board = Guid.NewGuid().ToString();
        await db.Query("""
          with added as (insert into boards(id,workspace_id,name)
            select $1,id,$2 from workspaces where id=$3 and owner_id=$4 returning id)
          insert into board_members select added.id,u.id,u.handle,'owner'
          from added join users_mirro u on u.id=$4
          """, board, name, workspace, user);
        return await Open(board, user);
    }

    public async Task<object?> Join(Guid code, string user)
    {
        var row = (await db.Query("""
          insert into board_members select i.board_id,u.id,u.handle,i.role
          from invites i join users_mirro u on u.id=$2 where code=$1 and expires>now()
          on conflict(board_id,user_id) do update set handle=excluded.handle returning board_id
          """, code, user)).FirstOrDefault();
        return row == null ? null : await Open((string)row["board_id"]!, user);
    }
}
