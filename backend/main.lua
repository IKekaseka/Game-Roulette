local millennium = require("millennium")
local lookup_completion_times = require("completion_times")

function GetCompletionTimes(app_id, game_name)
    return lookup_completion_times(app_id, game_name)
end

return {
    on_load = function()
        millennium.ready()
    end,
    GetCompletionTimes = GetCompletionTimes,
}
