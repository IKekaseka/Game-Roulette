local json = require("json")
local logger = require("logger")
local millennium = require("millennium")
local api = require("hltb_api")
local match = require("hltb_match")
local utils = require("hltb_utils")
local game_ids = require("game_ids")

local function has_times(data)
    return type(data) == "table" and (
        (type(data.comp_main) == "number" and data.comp_main > 0) or
        (type(data.comp_plus) == "number" and data.comp_plus > 0) or
        (type(data.comp_100) == "number" and data.comp_100 > 0)
    )
end

local function read_cache(filename)
    local file = io.open(millennium.get_install_path() .. "/" .. filename, "r")
    if not file then return nil end
    local contents = file:read("*a")
    file:close()
    local ok, result = pcall(json.decode, contents)
    if ok and type(result) == "table" then return result end
end

return function(app_id, game_name)
    local appid = tonumber(app_id)
    local unavailable = { success = false }
    if not appid or appid % 1 ~= 0 or appid <= 0 or appid >= 2147483648 then
        return json.encode(unavailable)
    end
    if type(game_name) ~= "string" or #game_name == 0 or #game_name > 512 then
        return json.encode(unavailable)
    end

    local ok, result = pcall(function()
        local key = tostring(appid)
        local cached = (read_cache("cache.json") or {})[key]
        if type(cached) == "table" and has_times(cached.data) and
            type(cached.data.comp_main) == "number" and cached.data.comp_main > 0 then
            logger:info("HowLongToBeat cache hit for app " .. key)
            return { success = true, data = cached.data, cached_at = cached.timestamp }
        end

        local mappings = (read_cache("id_cache.json") or {}).mappings or {}
        local hltb_id = game_ids[appid] or tonumber(mappings[key])
        local found = hltb_id and api.fetch_game_by_id(hltb_id)
        if not found then
            local query = utils.sanitize_game_name(game_name)
            if query == "" then return unavailable end
            local candidate, steam_id_verified = match.search_best_match(query, appid)
            if candidate and (steam_id_verified or utils.sanitize_game_name(candidate.game_name):lower() == query:lower()) then
                found = candidate
            end
        end
        if not found then return unavailable end
        local data = {
            comp_main = utils.seconds_to_hours(found.comp_main),
            comp_plus = utils.seconds_to_hours(found.comp_plus),
            comp_100 = utils.seconds_to_hours(found.comp_100),
        }
        if not has_times(data) then return unavailable end
        logger:info("HowLongToBeat direct lookup found times for app " .. key)
        return { success = true, data = data }
    end)

    if not ok then
        logger:warn("HowLongToBeat lookup failed for app " .. tostring(appid) .. ": " .. tostring(result))
        return json.encode(unavailable)
    end
    return json.encode(result)
end
