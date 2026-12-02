<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusRoute;
use App\Http\Requests\Api\Admin\BusRoute\StoreBusRouteRequest;
use App\Http\Requests\Api\Admin\BusRoute\UpdateBusRouteRequest;

class BusRouteController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index()
    {
        //
    }

    /**
     * Show the form for creating a new resource.
     */
    public function create()
    {
        //
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreBusRouteRequest $request)
    {
        //
    }

    /**
     * Display the specified resource.
     */
    public function show(BusRoute $busRoute)
    {
        //
    }

    /**
     * Show the form for editing the specified resource.
     */
    public function edit(BusRoute $busRoute)
    {
        //
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UpdateBusRouteRequest $request, BusRoute $busRoute)
    {
        //
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(BusRoute $busRoute)
    {
        //
    }
}
