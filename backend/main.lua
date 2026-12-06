local millennium = require("millennium")
local http = require("http")
local json = require("json")
local completion_times = require("completion_times")

function GetCompletionTimes(app_id, game_name)
    return completion_times.lookup(app_id, game_name)
end

function GetCachedCompletionTimes()
    return completion_times.cached()
end

local function get_steam_json(url)
    local ok, response = pcall(http.get, url, { timeout = 4 })
    if not ok or not response or response.status ~= 200 then return nil end
    local ok, data = pcall(json.decode, response.body)
    if ok and type(data) == "table" then return data end
end

function GetStoreDescription(app_id, language)
    local id = tonumber(app_id)
    if not id or id % 1 ~= 0 or id <= 0 or id >= 2147483648 then return "{}" end
    local key = string.format("%d", id)
    local locale = type(language) == "string" and language:match("^[a-z]+$") or "english"

    local store = get_steam_json("https://store.steampowered.com/api/appdetails?appids=" .. key
        .. "&cc=us&l=" .. locale .. "&filters=basic,screenshots")
    local entry = store and store[key]
    local data = entry and entry.success and entry.data
    if type(data) ~= "table" then return "{}" end
    local screenshots = {}
    if type(data.screenshots) == "table" then
        for _, shot in ipairs(data.screenshots) do
            if type(shot) == "table" and type(shot.path_full) == "string" then
                screenshots[#screenshots + 1] = shot.path_full
                if #screenshots == 6 then break end
            end
        end
    end
    return json.encode({
        description = data.short_description,
        about = data.about_the_game,
        screenshots = screenshots,
    })
end

function GetWishlistAchievementCount(app_id)
    local id = tonumber(app_id)
    if not id or id % 1 ~= 0 or id <= 0 or id >= 2147483648 then return "{}" end
    local key = string.format("%d", id)

    local store = get_steam_json("https://store.steampowered.com/api/appdetails?appids=" .. key
        .. "&cc=us&filters=achievements")
    local entry = store and store[key]
    local total = entry and entry.success and entry.data and entry.data.achievements and entry.data.achievements.total
    if type(total) == "number" and total > 0 and total % 1 == 0 then
        return json.encode({ total = total })
    end

    local stats = get_steam_json("https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid=" .. key)
    local achievements = stats and stats.achievementpercentages and stats.achievementpercentages.achievements
    if type(achievements) == "table" and #achievements > 0 then
        return json.encode({ total = #achievements })
    end
    return "{}"
end

return {
    on_load = function()
        millennium.ready()
    end,
    GetCompletionTimes = GetCompletionTimes,
    GetCachedCompletionTimes = GetCachedCompletionTimes,
    GetWishlistAchievementCount = GetWishlistAchievementCount,
    GetStoreDescription = GetStoreDescription,
}
