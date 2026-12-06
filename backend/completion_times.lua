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

local install_path = millennium.get_install_path():gsub("[/\\]+$", "")
local steam_path = install_path:gsub("[/\\][Mm]illennium$", "")
local roulette_cache_path = steam_path .. "/game-roulette-playtimes.jsonl"

local function read_cache(filename)
    local file = io.open(filename, "r")
    if not file then return nil end
    local contents = file:read("*a")
    file:close()
    local ok, result = pcall(json.decode, contents)
    if ok and type(result) == "table" then return result end
end

local function has_main(data)
    return type(data) == "table" and type(data.comp_main) == "number" and data.comp_main > 0
end

local function merge_cache(entries, key, entry)
    if type(entry) ~= "table" or (not has_times(entry.data) and entry.notFound ~= true) then return end
    local current = entries[key]
    local prefer_entry = not current or (has_main(entry.data) and not has_main(current.data))
        or (has_times(entry.data) and not has_times(current.data))
        or (has_main(entry.data) == has_main(current.data)
            and has_times(entry.data) == has_times(current.data)
            and (tonumber(entry.timestamp) or 0) > (tonumber(current.timestamp) or 0))
    local preferred, other = entry, current
    if not prefer_entry then preferred, other = current, entry end
    if has_times(preferred.data) and other and has_times(other.data) then
        local merged = {}
        for _, name in ipairs({"comp_main", "comp_plus", "comp_100"}) do
            local value = preferred.data[name]
            merged[name] = type(value) == "number" and value > 0 and value or other.data[name]
        end
        preferred = {data = merged, timestamp = preferred.timestamp}
    end
    entries[key] = preferred
end

local function read_roulette_cache()
    local entries = {}
    local file = io.open(roulette_cache_path, "r")
    if file then
        for line in file:lines() do
            local ok, entry = pcall(json.decode, line)
            if ok and type(entry) == "table" and type(entry.appid) == "string" then
                merge_cache(entries, entry.appid, entry)
            end
        end
        file:close()
    end
    return entries
end

local known_entries
local function cached_entries(refresh)
    if known_entries and not refresh then return known_entries end
    local entries = read_roulette_cache()
    for _, directory in ipairs({steam_path, steam_path .. "/millennium"}) do
        for key, entry in pairs(read_cache(directory .. "/cache.json") or {}) do
            if type(key) == "string" and key:match("^%d+$") then merge_cache(entries, key, entry) end
        end
    end
    known_entries = entries
    return known_entries
end

local function save_times(key, data)
    local timestamp = os.time()
    local file = io.open(roulette_cache_path, "a")
    if file then
        local written = file:write(json.encode({appid = key, data = data, timestamp = timestamp}) .. "\n")
        local closed = file:close()
        if not written or not closed then logger:warn("Could not save Game Roulette playtime for app " .. key) end
    else
        logger:warn("Could not open the Game Roulette playtime cache")
    end
    return timestamp
end

local function lookup(app_id, game_name)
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
        local cached = cached_entries()[key]
        if cached and has_main(cached.data) then
            logger:info("HowLongToBeat cache hit for app " .. key)
            return { success = true, data = cached.data, cached_at = cached.timestamp }
        end

        local mappings = (read_cache(install_path .. "/id_cache.json") or {}).mappings or {}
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
        local timestamp = save_times(key, data)
        merge_cache(known_entries, key, {data = data, timestamp = timestamp})
        return { success = true, data = data, cached_at = timestamp }
    end)

    if not ok then
        logger:warn("HowLongToBeat lookup failed for app " .. tostring(appid) .. ": " .. tostring(result))
        return json.encode(unavailable)
    end
    return json.encode(result)
end

return {
    lookup = lookup,
    cached = function()
        local entries = {}
        for key, entry in pairs(cached_entries(true)) do
            local data = has_times(entry.data) and {
                comp_main = entry.data.comp_main,
                comp_plus = entry.data.comp_plus,
                comp_100 = entry.data.comp_100,
            } or nil
            entries[key] = {data = data, timestamp = entry.timestamp, notFound = entry.notFound == true}
        end
        return json.encode(entries)
    end,
}
